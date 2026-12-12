import React, { useState } from 'react';
import { apiFetch, formatMoney, nuevoUuid } from '../api';

const ESTADOS = ['PENDIENTE', 'PARCIAL', 'RECIBIDA', 'CANCELADA'];
const CLASE_ESTADO = { PENDIENTE: 'badge-warn', PARCIAL: 'badge', RECIBIDA: 'badge-ok', CANCELADA: 'badge-muted' };
const LINEA_VACIA = { producto_id: '', cantidad: '1', precio: '0' };

export default function OrdenesView({ isAdmin, ordenes, proveedores, productos, bodegas, onReload, notifyOk, notifyErr }) {
  const [proveedorId, setProveedorId] = useState('');
  const [lineas, setLineas] = useState([{ ...LINEA_VACIA }]);
  const [filtroEstado, setFiltroEstado] = useState('');
  const [recibiendo, setRecibiendo] = useState(null); // { orden, bodegaId, cantidades, recepcionId }
  const [verHistorial, setVerHistorial] = useState(null);

  const prodMap = Object.fromEntries(productos.map((p) => [p.id, p]));
  const provMap = Object.fromEntries(proveedores.map((p) => [p.id, p.razon_social]));
  const visibles = ordenes.filter((o) => !filtroEstado || o.estado === filtroEstado);

  const cambiarLinea = (i, campo, valor) =>
    setLineas(lineas.map((l, j) => (j === i ? { ...l, [campo]: valor } : l)));

  const crearOrden = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/ordenes', {
        method: 'POST',
        body: JSON.stringify({
          proveedor_id: proveedorId,
          detalles: lineas.map((l) => ({
            producto_id: l.producto_id,
            cantidad_solicitada: parseInt(l.cantidad, 10),
            precio_unitario: Number(l.precio),
          })),
        }),
      });
      notifyOk('Orden de compra creada correctamente.');
      setLineas([{ ...LINEA_VACIA }]);
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const abrirRecepcion = (orden) => {
    const cantidades = Object.fromEntries(orden.detalles.map((d) => [d.producto_id, String(d.cantidad_pendiente)]));
    setRecibiendo({
      orden,
      bodegaId: String(orden.bodega_id || bodegas[0]?.id || ''),
      cantidades,
      // Un id por recepcion: si se reintenta el envio, el stock no se duplica.
      recepcionId: nuevoUuid(),
    });
  };

  const registrarRecepcion = async (e) => {
    e.preventDefault();
    const { orden, bodegaId, cantidades, recepcionId } = recibiendo;
    const detalles = orden.detalles
      .map((d) => ({ producto_id: d.producto_id, cantidad: parseInt(cantidades[d.producto_id] || '0', 10) }))
      .filter((d) => d.cantidad > 0);
    if (!detalles.length) return notifyErr(new Error('Indica al menos una cantidad a recibir.'));
    try {
      await apiFetch(`/api/ordenes/${orden.id}/recepciones`, {
        method: 'POST',
        body: JSON.stringify({ bodega_id: parseInt(bodegaId, 10), recepcion_id: recepcionId, detalles }),
      });
      notifyOk(`Recepción registrada en la bodega #${bodegaId}.`);
      setRecibiendo(null);
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const cancelarOrden = async (orden) => {
    const motivo = window.prompt('Motivo de la cancelación (opcional):');
    if (motivo === null) return;
    try {
      await apiFetch(`/api/ordenes/${orden.id}/cancelar`, {
        method: 'POST',
        body: JSON.stringify(motivo.trim() ? { motivo: motivo.trim() } : {}),
      });
      notifyOk(`Orden ${orden.id.slice(0, 8)}… cancelada.`);
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const progreso = (o) => {
    const pedido = o.detalles.reduce((s, d) => s + d.cantidad_solicitada, 0);
    const recibido = o.detalles.reduce((s, d) => s + d.cantidad_recibida, 0);
    return `${recibido} / ${pedido}`;
  };

  return (
    <>
      {isAdmin && (
        <form className="card" onSubmit={crearOrden}>
          <h3>Nueva Orden de Compra</h3>
          <div className="row">
            <div className="field">
              <label>Proveedor</label>
              <select value={proveedorId} onChange={(e) => setProveedorId(e.target.value)} required>
                <option value="">Selecciona proveedor...</option>
                {proveedores.map((pv) => <option key={pv.id} value={pv.id}>{pv.razon_social}</option>)}
              </select>
            </div>
          </div>
          {lineas.map((l, i) => (
            <div className="row" key={i}>
              <div className="field">
                <label>Producto</label>
                <select value={l.producto_id} onChange={(e) => cambiarLinea(i, 'producto_id', e.target.value)} required>
                  <option value="">Selecciona producto...</option>
                  {productos.filter((p) => p.activo !== false).map((p) => (
                    <option key={p.id} value={p.id}>{p.sku} — {p.nombre}</option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ maxWidth: '120px' }}>
                <label>Cantidad</label>
                <input type="number" min="1" value={l.cantidad} onChange={(e) => cambiarLinea(i, 'cantidad', e.target.value)} required />
              </div>
              <div className="field" style={{ maxWidth: '150px' }}>
                <label>Precio unitario</label>
                <input type="number" min="0" value={l.precio} onChange={(e) => cambiarLinea(i, 'precio', e.target.value)} required />
              </div>
              {lineas.length > 1 && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLineas(lineas.filter((_, j) => j !== i))}>Quitar</button>
              )}
            </div>
          ))}
          <div className="row">
            <button type="button" className="btn btn-secondary" onClick={() => setLineas([...lineas, { ...LINEA_VACIA }])}>+ Agregar producto</button>
            <button className="btn" type="submit">Crear orden</button>
          </div>
        </form>
      )}

      {recibiendo && (
        <form className="card" onSubmit={registrarRecepcion}>
          <h3>Recibir mercancía — orden {recibiendo.orden.id.slice(0, 8)}…</h3>
          <p className="stat-sub" style={{ marginBottom: '0.8rem' }}>
            Puedes recibir solo una parte: deja en 0 lo que aún no llegó. La orden queda PARCIAL hasta completarse.
          </p>
          <div className="field" style={{ maxWidth: '280px' }}>
            <label>Bodega destino</label>
            <select value={recibiendo.bodegaId} onChange={(e) => setRecibiendo({ ...recibiendo, bodegaId: e.target.value })} required>
              {bodegas.map((b) => <option key={b.id} value={b.id}>#{b.id} — {b.nombre}</option>)}
            </select>
          </div>
          <table>
            <thead><tr><th>Producto</th><th>Pedido</th><th>Recibido</th><th>Pendiente</th><th>Recibir ahora</th></tr></thead>
            <tbody>
              {recibiendo.orden.detalles.map((d) => (
                <tr key={d.producto_id}>
                  <td>{prodMap[d.producto_id]?.sku || d.producto_id.slice(0, 8)} — {prodMap[d.producto_id]?.nombre || ''}</td>
                  <td>{d.cantidad_solicitada}</td>
                  <td>{d.cantidad_recibida}</td>
                  <td>{d.cantidad_pendiente}</td>
                  <td>
                    <input
                      type="number" min="0" max={d.cantidad_pendiente} style={{ width: '90px' }}
                      disabled={d.cantidad_pendiente === 0}
                      value={recibiendo.cantidades[d.producto_id]}
                      onChange={(e) => setRecibiendo({ ...recibiendo, cantidades: { ...recibiendo.cantidades, [d.producto_id]: e.target.value } })}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row" style={{ marginTop: '0.8rem' }}>
            <button className="btn" type="submit">Registrar recepción</button>
            <button type="button" className="btn btn-secondary" onClick={() => setRecibiendo(null)}>Cerrar</button>
          </div>
        </form>
      )}

      <div className="card">
        <div className="row" style={{ marginBottom: '1rem', justifyContent: 'space-between' }}>
          <h3 style={{ marginBottom: 0 }}>Listado de Órdenes de Compra</h3>
          <div className="field" style={{ maxWidth: '220px' }}>
            <label>Estado</label>
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
              <option value="">Todos</option>
              {ESTADOS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        {!visibles.length ? <div className="empty">No hay órdenes para mostrar.</div> : (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr><th>ID</th><th>Proveedor</th><th>Productos</th><th>Total</th><th>Estado</th><th>Recibido</th><th>Acciones</th></tr>
              </thead>
              <tbody>
                {visibles.map((o) => {
                  const total = o.detalles.reduce((s, d) => s + d.cantidad_solicitada * d.precio_unitario, 0);
                  const abierta = o.estado === 'PENDIENTE' || o.estado === 'PARCIAL';
                  return (
                    <React.Fragment key={o.id}>
                      <tr>
                        <td>{o.id.slice(0, 8)}…</td>
                        <td>{provMap[o.proveedor_id] || o.proveedor_id.slice(0, 8)}</td>
                        <td>{o.detalles.map((d) => `${prodMap[d.producto_id]?.sku || d.producto_id.slice(0, 6)} ×${d.cantidad_solicitada}`).join(', ')}</td>
                        <td>{formatMoney(total)}</td>
                        <td>
                          <span className={`badge ${CLASE_ESTADO[o.estado] || ''}`}>{o.estado}</span>
                          {o.motivo_cancelacion && <div className="stat-sub">{o.motivo_cancelacion}</div>}
                        </td>
                        <td>{progreso(o)}</td>
                        <td>
                          <div className="row" style={{ gap: '0.4rem' }}>
                            {abierta && <button className="btn btn-secondary btn-sm" onClick={() => abrirRecepcion(o)}>Recibir</button>}
                            {abierta && isAdmin && <button className="btn btn-secondary btn-sm" onClick={() => cancelarOrden(o)}>Cancelar</button>}
                            {o.recepciones.length > 0 && (
                              <button className="btn btn-secondary btn-sm" onClick={() => setVerHistorial(verHistorial === o.id ? null : o.id)}>
                                Recepciones ({o.recepciones.length})
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {verHistorial === o.id && (
                        <tr>
                          <td colSpan="7">
                            {o.recepciones.map((r) => (
                              <div key={r.id} className="stat-sub">
                                #{r.numero} · {r.creado_en} · bodega #{r.bodega_id} ·{' '}
                                {r.detalles.map((d) => `${prodMap[d.producto_id]?.sku || d.producto_id.slice(0, 6)} ×${d.cantidad}`).join(', ')}
                              </div>
                            ))}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
