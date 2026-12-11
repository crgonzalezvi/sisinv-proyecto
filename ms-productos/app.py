import os
import uuid
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import inspect, text

load_dotenv()

app = Flask(__name__)

import json as _json
import sys as _sys
import time as _time
from flask import g as _g

@app.before_request
def _sisinv_log_before():
    _g._inicio = _time.perf_counter()
    _g._request_id = request.headers.get("X-Request-Id") or str(uuid.uuid4())

@app.after_request
def _sisinv_log_after(response):
    duracion_ms = round((_time.perf_counter() - getattr(_g, "_inicio", _time.perf_counter())) * 1000, 2)
    req_id = getattr(_g, "_request_id", str(uuid.uuid4()))
    response.headers["X-Request-Id"] = req_id
    registro = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "service": "ms-productos",
        "level": "ERROR" if response.status_code >= 500 else ("WARN" if response.status_code >= 400 else "INFO"),
        "request_id": req_id,
        "method": request.method,
        "path": request.path,
        "status": response.status_code,
        "duration_ms": duracion_ms,
        "user_id": request.headers.get("X-Usuario-Id"),
    }
    print(_json.dumps(registro, ensure_ascii=False), file=_sys.stdout, flush=True)
    return response


db_user = os.getenv('DB_USERNAME', 'root')
db_pass = os.getenv('DB_PASSWORD', '')
db_host = os.getenv('DB_HOST', '127.0.0.1')
db_port = os.getenv('DB_PORT', '3306')
db_name = os.getenv('DB_DATABASE', 'db_productos')

app.config['SQLALCHEMY_DATABASE_URI'] = f'mysql+pymysql://{db_user}:{db_pass}@{db_host}:{db_port}/{db_name}'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['SQLALCHEMY_ENGINE_OPTIONS'] = {'pool_pre_ping': True}

db = SQLAlchemy(app)

CATEGORIA_POR_DEFECTO = 'General'
UNIDAD_POR_DEFECTO = 'unidad'


def ahora():
    return datetime.now(timezone.utc)


# --- MODELOS ---

class Categoria(db.Model):
    """Categoria de productos. Si tiene parent_id es una subcategoria."""
    __tablename__ = 'categorias'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    nombre = db.Column(db.String(100), nullable=False)
    descripcion = db.Column(db.Text, nullable=True)
    parent_id = db.Column(db.Integer, db.ForeignKey('categorias.id'), nullable=True)
    created_at = db.Column(db.DateTime, default=ahora)

    def to_dict(self):
        return {
            'id': self.id,
            'nombre': self.nombre,
            'descripcion': self.descripcion,
            'parent_id': self.parent_id,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class Producto(db.Model):
    __tablename__ = 'productos'

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    sku = db.Column(db.String(50), unique=True, nullable=False)
    nombre = db.Column(db.String(150), nullable=False)
    descripcion = db.Column(db.Text, nullable=True)
    precio = db.Column(db.Numeric(10, 2), nullable=False)
    unidad_medida = db.Column(db.String(20), nullable=False, default=UNIDAD_POR_DEFECTO,
                              server_default=UNIDAD_POR_DEFECTO)
    categoria_id = db.Column(db.Integer, db.ForeignKey('categorias.id'), nullable=True)
    # Referencia logica a ms-proveedores: no hay FK porque cada servicio tiene su propia BD (RNF02).
    proveedor_id = db.Column(db.String(36), nullable=True)
    activo = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=ahora)

    categoria_rel = db.relationship('Categoria', lazy='joined')

    def to_dict(self):
        return {
            'id': self.id,
            'sku': self.sku,
            'nombre': self.nombre,
            'descripcion': self.descripcion,
            'precio': float(self.precio),
            'unidad_medida': self.unidad_medida,
            'categoria_id': self.categoria_id,
            'categoria': self.categoria_rel.nombre if self.categoria_rel else None,
            'proveedor_id': self.proveedor_id,
            'activo': self.activo,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


# --- ESQUEMA ---

def obtener_o_crear_categoria(nombre):
    nombre = nombre.strip()
    categoria = Categoria.query.filter_by(nombre=nombre, parent_id=None).first()
    if not categoria:
        categoria = Categoria(nombre=nombre)
        db.session.add(categoria)
        db.session.flush()
    return categoria


def migrar_esquema():
    """Adapta una tabla `productos` creada con la version anterior (columna de texto `categoria`)."""
    columnas = {c['name'] for c in inspect(db.engine).get_columns('productos')}
    if 'categoria_id' in columnas:
        return

    with db.engine.begin() as conn:
        conn.execute(text(
            "ALTER TABLE productos "
            "ADD COLUMN unidad_medida VARCHAR(20) NOT NULL DEFAULT 'unidad', "
            "ADD COLUMN categoria_id INT NULL, "
            "ADD COLUMN proveedor_id VARCHAR(36) NULL, "
            "ADD CONSTRAINT fk_productos_categoria FOREIGN KEY (categoria_id) REFERENCES categorias(id)"
        ))

    if 'categoria' in columnas:
        nombres = db.session.execute(text(
            "SELECT DISTINCT categoria FROM productos WHERE categoria IS NOT NULL AND categoria <> ''"
        )).scalars().all()
        for nombre in nombres:
            categoria = obtener_o_crear_categoria(nombre)
            db.session.execute(
                text("UPDATE productos SET categoria_id = :cid WHERE categoria = :nombre"),
                {'cid': categoria.id, 'nombre': nombre}
            )
        db.session.commit()


with app.app_context():
    db.create_all()
    migrar_esquema()
    # Con `gunicorn --preload` los workers heredan el pool por fork: se descarta para que cada uno abra el suyo.
    db.engine.dispose()


# --- UTILIDADES ---

def error(mensaje, codigo):
    return jsonify({'error': mensaje}), codigo


def parsear_precio(valor):
    try:
        precio = Decimal(str(valor))
    except (InvalidOperation, ValueError):
        return None
    return precio if precio.is_finite() and precio >= 0 else None


def ids_con_descendientes(categoria_id):
    """Devuelve el id dado y los de todas sus subcategorias."""
    ids = {categoria_id}
    pendientes = [categoria_id]
    while pendientes:
        hijos = Categoria.query.filter(Categoria.parent_id.in_(pendientes)).all()
        pendientes = [h.id for h in hijos if h.id not in ids]
        ids.update(pendientes)
    return ids


def resolver_categoria(data):
    """Obtiene la categoria de un payload (por `categoria_id` o por nombre en `categoria`).

    Devuelve (categoria, mensaje_error). Si el payload no menciona categoria, devuelve (None, None).
    """
    if data.get('categoria_id') is not None:
        categoria = db.session.get(Categoria, data['categoria_id'])
        if not categoria:
            return None, 'La categoria indicada no existe'
        return categoria, None
    if data.get('categoria'):
        return obtener_o_crear_categoria(str(data['categoria'])), None
    return None, None


# --- RUTAS: PRODUCTOS ---

@app.route('/api/productos', methods=['GET'])
def listar_productos():
    """Lista productos. Filtros: q, sku, categoria_id, categoria, proveedor_id, activo (true|false|all)."""
    consulta = Producto.query

    activo = request.args.get('activo', 'true').lower()
    if activo != 'all':
        consulta = consulta.filter(Producto.activo.is_(activo != 'false'))

    q = request.args.get('q')
    if q:
        patron = f'%{q}%'
        consulta = consulta.filter(db.or_(Producto.nombre.ilike(patron), Producto.sku.ilike(patron)))

    if request.args.get('sku'):
        consulta = consulta.filter(Producto.sku == request.args['sku'])

    if request.args.get('proveedor_id'):
        consulta = consulta.filter(Producto.proveedor_id == request.args['proveedor_id'])

    if request.args.get('categoria_id'):
        if not request.args['categoria_id'].isdigit():
            return error('categoria_id debe ser numerico', 400)
        consulta = consulta.filter(
            Producto.categoria_id.in_(ids_con_descendientes(int(request.args['categoria_id'])))
        )

    if request.args.get('categoria'):
        categorias = Categoria.query.filter(Categoria.nombre.ilike(request.args['categoria'])).all()
        ids = set()
        for c in categorias:
            ids |= ids_con_descendientes(c.id)
        consulta = consulta.filter(Producto.categoria_id.in_(ids))

    productos = consulta.order_by(Producto.nombre).all()
    return jsonify([p.to_dict() for p in productos]), 200


@app.route('/api/productos', methods=['POST'])
def crear_producto():
    data = request.get_json(silent=True)

    if not data or not data.get('sku') or not data.get('nombre') or data.get('precio') is None:
        return error('Los campos sku, nombre y precio son obligatorios', 400)

    precio = parsear_precio(data['precio'])
    if precio is None:
        return error('El precio debe ser un numero mayor o igual a 0', 400)

    if Producto.query.filter_by(sku=data['sku']).first():
        return error('Ya existe un producto con ese SKU', 409)

    categoria, mensaje = resolver_categoria(data)
    if mensaje:
        return error(mensaje, 422)
    if not categoria:
        categoria = obtener_o_crear_categoria(CATEGORIA_POR_DEFECTO)

    nuevo = Producto(
        sku=data['sku'],
        nombre=data['nombre'],
        descripcion=data.get('descripcion', ''),
        precio=precio,
        unidad_medida=data.get('unidad_medida') or UNIDAD_POR_DEFECTO,
        categoria_id=categoria.id,
        proveedor_id=data.get('proveedor_id')
    )

    db.session.add(nuevo)
    db.session.commit()

    return jsonify({
        'mensaje': 'Producto creado exitosamente',
        'producto': nuevo.to_dict()
    }), 201


@app.route('/api/productos/<string:producto_id>', methods=['GET'])
def obtener_producto(producto_id):
    producto = db.session.get(Producto, producto_id)
    if not producto:
        return error('Producto no encontrado', 404)
    return jsonify(producto.to_dict()), 200


@app.route('/api/productos/<string:producto_id>', methods=['PUT', 'PATCH'])
def actualizar_producto(producto_id):
    producto = db.session.get(Producto, producto_id)
    if not producto:
        return error('Producto no encontrado', 404)

    data = request.get_json(silent=True)
    if not data:
        return error('El cuerpo de la peticion es obligatorio', 400)

    if 'sku' in data:
        if not data['sku']:
            return error('El sku no puede estar vacio', 400)
        otro = Producto.query.filter(Producto.sku == data['sku'], Producto.id != producto.id).first()
        if otro:
            return error('Ya existe un producto con ese SKU', 409)
        producto.sku = data['sku']

    if 'nombre' in data:
        if not data['nombre']:
            return error('El nombre no puede estar vacio', 400)
        producto.nombre = data['nombre']

    if 'precio' in data:
        precio = parsear_precio(data['precio'])
        if precio is None:
            return error('El precio debe ser un numero mayor o igual a 0', 400)
        producto.precio = precio

    categoria, mensaje = resolver_categoria(data)
    if mensaje:
        return error(mensaje, 422)
    if categoria:
        producto.categoria_id = categoria.id

    for campo in ('descripcion', 'unidad_medida', 'proveedor_id'):
        if campo in data:
            setattr(producto, campo, data[campo])

    if 'activo' in data:
        producto.activo = bool(data['activo'])

    db.session.commit()
    return jsonify({
        'mensaje': 'Producto actualizado exitosamente',
        'producto': producto.to_dict()
    }), 200


@app.route('/api/productos/<string:producto_id>', methods=['DELETE'])
def dar_de_baja_producto(producto_id):
    """Baja logica: el producto se conserva para no romper el historial de inventario."""
    producto = db.session.get(Producto, producto_id)
    if not producto:
        return error('Producto no encontrado', 404)

    producto.activo = False
    db.session.commit()
    return jsonify({'mensaje': 'Producto dado de baja', 'producto': producto.to_dict()}), 200


# --- RUTAS: CATEGORIAS ---
# Viven bajo /api/productos/categorias porque el API Gateway enruta por el primer segmento (/api/productos/...).

@app.route('/api/productos/categorias', methods=['GET'])
def listar_categorias():
    """Lista categorias. Con ?parent_id=N solo las hijas de N; con ?raiz=true solo las de primer nivel."""
    consulta = Categoria.query
    if request.args.get('parent_id'):
        if not request.args['parent_id'].isdigit():
            return error('parent_id debe ser numerico', 400)
        consulta = consulta.filter_by(parent_id=int(request.args['parent_id']))
    elif request.args.get('raiz', '').lower() == 'true':
        consulta = consulta.filter(Categoria.parent_id.is_(None))
    return jsonify([c.to_dict() for c in consulta.order_by(Categoria.nombre).all()]), 200


@app.route('/api/productos/categorias', methods=['POST'])
def crear_categoria():
    data = request.get_json(silent=True)
    if not data or not str(data.get('nombre', '')).strip():
        return error('El campo nombre es obligatorio', 400)

    parent_id = data.get('parent_id')
    if parent_id is not None and not db.session.get(Categoria, parent_id):
        return error('La categoria padre no existe', 422)

    nombre = data['nombre'].strip()
    if Categoria.query.filter_by(nombre=nombre, parent_id=parent_id).first():
        return error('Ya existe una categoria con ese nombre en el mismo nivel', 409)

    nueva = Categoria(nombre=nombre, descripcion=data.get('descripcion'), parent_id=parent_id)
    db.session.add(nueva)
    db.session.commit()
    return jsonify({'mensaje': 'Categoria creada exitosamente', 'categoria': nueva.to_dict()}), 201


@app.route('/api/productos/categorias/<int:categoria_id>', methods=['GET'])
def obtener_categoria(categoria_id):
    categoria = db.session.get(Categoria, categoria_id)
    if not categoria:
        return error('Categoria no encontrada', 404)

    detalle = categoria.to_dict()
    detalle['subcategorias'] = [
        c.to_dict() for c in Categoria.query.filter_by(parent_id=categoria.id).order_by(Categoria.nombre)
    ]
    return jsonify(detalle), 200


@app.route('/api/productos/categorias/<int:categoria_id>', methods=['PUT', 'PATCH'])
def actualizar_categoria(categoria_id):
    categoria = db.session.get(Categoria, categoria_id)
    if not categoria:
        return error('Categoria no encontrada', 404)

    data = request.get_json(silent=True)
    if not data:
        return error('El cuerpo de la peticion es obligatorio', 400)

    nombre = categoria.nombre
    if 'nombre' in data:
        nombre = str(data['nombre'] or '').strip()
        if not nombre:
            return error('El nombre no puede estar vacio', 400)

    parent_id = categoria.parent_id
    if 'parent_id' in data:
        parent_id = data['parent_id']
        if parent_id is not None:
            if not db.session.get(Categoria, parent_id):
                return error('La categoria padre no existe', 422)
            if parent_id in ids_con_descendientes(categoria.id):
                return error('Una categoria no puede ser su propia ascendiente', 422)

    duplicada = Categoria.query.filter(
        Categoria.nombre == nombre, Categoria.parent_id == parent_id, Categoria.id != categoria.id
    ).first()
    if duplicada:
        return error('Ya existe una categoria con ese nombre en el mismo nivel', 409)

    categoria.nombre = nombre
    categoria.parent_id = parent_id
    if 'descripcion' in data:
        categoria.descripcion = data['descripcion']

    db.session.commit()
    return jsonify({'mensaje': 'Categoria actualizada exitosamente', 'categoria': categoria.to_dict()}), 200


@app.route('/api/productos/categorias/<int:categoria_id>', methods=['DELETE'])
def eliminar_categoria(categoria_id):
    categoria = db.session.get(Categoria, categoria_id)
    if not categoria:
        return error('Categoria no encontrada', 404)

    if Categoria.query.filter_by(parent_id=categoria.id).first():
        return error('No se puede eliminar una categoria con subcategorias', 409)
    if Producto.query.filter_by(categoria_id=categoria.id).first():
        return error('No se puede eliminar una categoria con productos asociados', 409)

    db.session.delete(categoria)
    db.session.commit()
    return jsonify({'mensaje': 'Categoria eliminada'}), 200


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=8002, debug=True)
