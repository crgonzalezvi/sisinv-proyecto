import express from 'express';
import jwt from 'jsonwebtoken';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const app = express();
const db = new DatabaseSync(process.env.DB_PATH || 'ordenes.sqlite');
const productos = process.env.MS_PRODUCTOS_URL || 'http://127.0.0.1:8002';
const inventario = process.env.MS_INVENTARIO_URL || 'http://127.0.0.1:8003';
const proveedores = process.env.MS_PROVEEDORES_URL || 'http://127.0.0.1:8004';
const ruta = '/api/ordenes';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

db.exec(`CREATE TABLE IF NOT EXISTS ordenes (
    id TEXT PRIMARY KEY, proveedor_id TEXT NOT NULL, usuario_id TEXT NOT NULL,
    detalles TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'PENDIENTE', bodega_id INTEGER
)`);
// Bases creadas antes de las recepciones parciales y la cancelacion.
const columnas = db.prepare('PRAGMA table_info(ordenes)').all().map(c => c.name);
for (const [columna, tipo] of [['cancelado_en', 'TEXT'], ['motivo_cancelacion', 'TEXT']]) {
    if (!columnas.includes(columna)) db.exec(`ALTER TABLE ordenes ADD COLUMN ${columna} ${tipo}`);
}
db.exec(`CREATE TABLE IF NOT EXISTS recepciones (
    id TEXT PRIMARY KEY, orden_id TEXT NOT NULL, numero INTEGER NOT NULL, bodega_id INTEGER NOT NULL,
    detalles TEXT NOT NULL, usuario_id TEXT NOT NULL, creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (orden_id, numero)
)`);
app.use(express.json());

app.use((req, res, next) => {
    const inicio = performance.now();
    const requestId = req.get('X-Request-Id') || randomUUID();
    res.setHeader('X-Request-Id', requestId);
    req.requestId = requestId; // lo reenvian las llamadas a otros servicios
    res.on('finish', () => {
        const duracionMs = Math.round((performance.now() - inicio) * 100) / 100;
        const nivel = res.statusCode >= 500 ? 'ERROR' : (res.statusCode >= 400 ? 'WARN' : 'INFO');
        console.log(JSON.stringify({
            timestamp: new Date().toISOString(),
            service: 'ms-ordenes',
            level: nivel,
            request_id: requestId,
            method: req.method,
            path: req.originalUrl,
            status: res.statusCode,
            duration_ms: duracionMs,
            user_id: req.get('X-Usuario-Id') || req.usuario?.sub || null,
        }));
    });
    next();
});

app.use(ruta, (req, res, next) => {
    if (!process.env.JWT_SECRET) return res.status(503).json({ error: 'Falta configurar JWT_SECRET.' });
    try {
        const token = req.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
        req.usuario = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        if (!req.usuario.sub || !req.usuario.exp) throw new Error();
    } catch {
        return res.status(401).json({ error: 'Token inválido o vencido.' });
    }
    next();
});

/** Orden con lo recibido y lo pendiente de cada linea, y sus recepciones. */
function armarOrden(fila) {
    const recepciones = db.prepare('SELECT * FROM recepciones WHERE orden_id = ? ORDER BY numero').all(fila.id)
        .map(r => ({ ...r, detalles: JSON.parse(r.detalles) }));
    const recibido = new Map();
    for (const r of recepciones) {
        for (const d of r.detalles) recibido.set(d.producto_id, (recibido.get(d.producto_id) || 0) + d.cantidad);
    }
    // Ordenes recibidas antes de que existieran las recepciones parciales: se recibieron completas.
    const legada = fila.estado === 'RECIBIDA' && !recepciones.length;
    const detalles = JSON.parse(fila.detalles).map(d => {
        const cantidadRecibida = legada ? d.cantidad_solicitada : (recibido.get(d.producto_id) || 0);
        return { ...d, cantidad_recibida: cantidadRecibida, cantidad_pendiente: Math.max(0, d.cantidad_solicitada - cantidadRecibida) };
    });
    return { ...fila, detalles, recepciones };
}

function leerOrden(id) {
    const fila = db.prepare('SELECT * FROM ordenes WHERE id = ?').get(id);
    if (!fila) throw Object.assign(new Error('Orden no encontrada.'), { status: 404 });
    return armarOrden(fila);
}

// Una sola operacion a la vez por orden (recibir y cancelar no deben cruzarse). Basta un proceso: la base es SQLite.
const cerrojos = new Map();
async function conCerrojo(id, tarea) {
    const anterior = cerrojos.get(id) || Promise.resolve();
    const actual = anterior.catch(() => {}).then(tarea);
    cerrojos.set(id, actual);
    try { return await actual; } finally { if (cerrojos.get(id) === actual) cerrojos.delete(id); }
}

/** Id de recepcion determinista: reintentar la misma recepcion de una orden produce el mismo id (idempotencia). */
function idRecepcion(ordenId, numero) {
    const h = createHash('sha256').update(`${ordenId}:${numero}`).digest('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function solicitar(url, req, cuerpo) {
    if (cuerpo && !process.env.ORDENES_INTERNAL_KEY) {
        throw Object.assign(new Error('Falta configurar la clave interna de Inventario.'), { status: 503 });
    }
    const respuesta = await fetch(url, {
        method: cuerpo ? 'POST' : 'GET',
        headers: { ...(cuerpo && { 'X-Ordenes-Key': process.env.ORDENES_INTERNAL_KEY }), Authorization: req.get('authorization'), ...(req.get('x-usuario-id') && { 'X-Usuario-Id': req.get('x-usuario-id') }), ...(req.requestId && { 'X-Request-Id': req.requestId }), Accept: 'application/json', 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000),
        body: cuerpo && JSON.stringify(cuerpo),
    });
    if (!respuesta.ok) {
        const status = respuesta.status === 404 ? 422 : respuesta.status;
        throw Object.assign(new Error('El servicio rechazó la operación: ' + new URL(url).pathname), { status });
    }
    return respuesta.json();
}

app.post(ruta, async (req, res) => {
    if (String(req.usuario.rol_id) !== '1') return res.status(403).json({ error: 'Se requiere administrador.' });
    const { proveedor_id, detalles } = req.body || {};
    if (!uuid.test(proveedor_id) || !Array.isArray(detalles) || !detalles.length) {
        return res.status(400).json({ error: 'Indica el proveedor y al menos un producto.' });
    }
    const ids = new Set();
    const lineas = [];
    for (const detalle of detalles) {
        const { producto_id, cantidad_solicitada, precio_unitario } = detalle || {};
        if (!uuid.test(producto_id) || ids.has(producto_id.toLowerCase()) ||
            !Number.isInteger(cantidad_solicitada) || cantidad_solicitada < 1 || cantidad_solicitada > 2147483647 ||
            !Number.isFinite(precio_unitario) || precio_unitario < 0) {
            return res.status(400).json({ error: 'Revisa el producto, la cantidad y el precio de cada línea.' });
        }
        ids.add(producto_id.toLowerCase());
        lineas.push({ producto_id: producto_id.toLowerCase(), cantidad_solicitada, precio_unitario });
    }
    const proveedor = await solicitar(proveedores + '/api/proveedores/' + proveedor_id, req);
    if (!proveedor.activo) return res.status(422).json({ error: 'Proveedor inactivo.' });
    for (const id of ids) await solicitar(productos + '/api/productos/' + id, req);

    const id = randomUUID();
    db.prepare('INSERT INTO ordenes (id, proveedor_id, usuario_id, detalles) VALUES (?, ?, ?, ?)')
        .run(id, proveedor_id, String(req.usuario.sub), JSON.stringify(lineas));
    res.status(201).json(leerOrden(id));
});

const ESTADOS = ['PENDIENTE', 'PARCIAL', 'RECIBIDA', 'CANCELADA'];

app.get(ruta, (req, res) => {
    const { estado, proveedor_id: proveedor } = req.query;
    if (estado !== undefined && !ESTADOS.includes(estado)) return res.status(400).json({ error: 'Estado inválido.' });
    const filas = db.prepare(
        'SELECT * FROM ordenes WHERE (? IS NULL OR estado = ?) AND (? IS NULL OR proveedor_id = ?) ORDER BY rowid DESC'
    ).all(estado ?? null, estado ?? null, proveedor ?? null, proveedor ?? null);
    res.json(filas.map(armarOrden));
});

app.get(ruta + '/:id', (req, res) => res.json(leerOrden(req.params.id)));

/**
 * Recibe mercancia contra una orden. Sin `detalles` recibe todo lo pendiente; con `detalles` recibe solo esas
 * cantidades (recepcion parcial). `recepcion_id` (uuid, opcional) permite reintentar sin duplicar el stock.
 */
app.post(ruta + '/:id/recepciones', async (req, res) => {
    const bodega = req.body?.bodega_id;
    if (!Number.isSafeInteger(bodega) || bodega < 1) return res.status(400).json({ error: 'Bodega inválida.' });
    const idCliente = req.body?.recepcion_id;
    if (idCliente !== undefined && !(typeof idCliente === 'string' && uuid.test(idCliente))) {
        return res.status(400).json({ error: 'recepcion_id debe ser un UUID.' });
    }

    const resultado = await conCerrojo(req.params.id, async () => {
        const orden = leerOrden(req.params.id);

        if (idCliente) {
            const previa = db.prepare('SELECT orden_id FROM recepciones WHERE id = ?').get(idCliente);
            if (previa) {
                if (previa.orden_id !== orden.id) throw Object.assign(new Error('recepcion_id ya se usó en otra orden.'), { status: 409 });
                return orden;
            }
        }
        if (orden.estado === 'CANCELADA') throw Object.assign(new Error('La orden está cancelada.'), { status: 409 });

        let lineas;
        if (req.body?.detalles === undefined) {
            lineas = orden.detalles.filter(d => d.cantidad_pendiente > 0)
                .map(d => ({ producto_id: d.producto_id, cantidad: d.cantidad_pendiente }));
            if (!lineas.length) {
                // Orden ya completa: repetir la misma peticion es inocuo, pero no en otra bodega.
                const ultima = orden.recepciones.at(-1);
                if ((ultima?.bodega_id ?? orden.bodega_id) !== bodega) throw Object.assign(new Error('Orden recibida en otra bodega.'), { status: 409 });
                return orden;
            }
        } else {
            const pedidas = req.body.detalles;
            if (!Array.isArray(pedidas) || !pedidas.length) throw Object.assign(new Error('Indica al menos una línea a recibir.'), { status: 400 });
            const vistos = new Set();
            lineas = pedidas.map(l => {
                const linea = orden.detalles.find(d => d.producto_id === l?.producto_id);
                if (!linea) throw Object.assign(new Error('El producto no pertenece a la orden.'), { status: 422 });
                if (vistos.has(l.producto_id)) throw Object.assign(new Error('Producto repetido en la recepción.'), { status: 400 });
                vistos.add(l.producto_id);
                if (!Number.isInteger(l.cantidad) || l.cantidad < 1) throw Object.assign(new Error('Cantidad inválida.'), { status: 400 });
                if (l.cantidad > linea.cantidad_pendiente) {
                    throw Object.assign(new Error(`Solo quedan ${linea.cantidad_pendiente} por recibir de ${l.producto_id}.`), { status: 422 });
                }
                return { producto_id: l.producto_id, cantidad: l.cantidad };
            });
        }

        const numero = (orden.recepciones.at(-1)?.numero ?? 0) + 1;
        const recepcionId = idCliente || idRecepcion(orden.id, numero);
        await solicitar(inventario + '/api/inventario/recepciones', req, {
            orden_id: orden.id, recepcion_id: recepcionId, bodega_id: bodega, detalles: lineas,
        });

        const completa = orden.detalles.every(d => d.cantidad_pendiente - (lineas.find(l => l.producto_id === d.producto_id)?.cantidad ?? 0) <= 0);
        db.exec('BEGIN');
        try {
            db.prepare('INSERT INTO recepciones (id, orden_id, numero, bodega_id, detalles, usuario_id) VALUES (?, ?, ?, ?, ?, ?)')
                .run(recepcionId, orden.id, numero, bodega, JSON.stringify(lineas), String(req.usuario.sub));
            db.prepare('UPDATE ordenes SET estado = ?, bodega_id = ? WHERE id = ?').run(completa ? 'RECIBIDA' : 'PARCIAL', bodega, orden.id);
            db.exec('COMMIT');
        } catch (error) {
            db.exec('ROLLBACK');
            throw error;
        }
        return leerOrden(orden.id);
    });
    res.json(resultado);
});

/** Cancela una orden pendiente o parcialmente recibida (administrador). Lo ya recibido se conserva. */
app.post(ruta + '/:id/cancelar', async (req, res) => {
    if (String(req.usuario.rol_id) !== '1') return res.status(403).json({ error: 'Se requiere administrador.' });
    const motivo = req.body?.motivo;
    if (motivo !== undefined && (typeof motivo !== 'string' || motivo.length > 255)) {
        return res.status(400).json({ error: 'El motivo debe ser texto de hasta 255 caracteres.' });
    }
    const resultado = await conCerrojo(req.params.id, async () => {
        const orden = leerOrden(req.params.id);
        if (!['PENDIENTE', 'PARCIAL'].includes(orden.estado)) {
            throw Object.assign(new Error(`La orden está ${orden.estado}; solo se cancelan las PENDIENTE o PARCIAL.`), { status: 409 });
        }
        db.prepare("UPDATE ordenes SET estado = 'CANCELADA', cancelado_en = CURRENT_TIMESTAMP, motivo_cancelacion = ? WHERE id = ?")
            .run(motivo ?? null, orden.id);
        return leerOrden(orden.id);
    });
    res.json(resultado);
});

app.use((error, req, res, next) => {
    const status = error.status || (['TypeError', 'TimeoutError'].includes(error.name) ? 503 : 500);
    res.status(status).json({ error: status >= 500 ? 'No se pudo completar la operación.' : error.message });
});

app.listen(process.env.PORT || 8005, process.env.HOST || '0.0.0.0', () => {
    console.log(`ms-ordenes escuchando en puerto ${process.env.PORT || 8005}`);
});