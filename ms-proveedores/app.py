import os
from dotenv import load_dotenv
load_dotenv()
import re
from datetime import datetime, timezone
from uuid import uuid4

import jwt
import requests
from flask import Flask, request
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy.exc import IntegrityError

app = Flask(__name__)
app.config["SQLALCHEMY_DATABASE_URI"] = os.getenv("DATABASE_URL", "sqlite:///proveedores.sqlite")
db = SQLAlchemy(app)
RUTA = "/api/proveedores"
MS_PRODUCTOS_URL = os.getenv("MS_PRODUCTOS_URL", "http://127.0.0.1:8002").rstrip("/")
TIMEOUT_PRODUCTOS = 5
CAMPOS = ("identificacion_tributaria", "razon_social", "contacto", "correo", "telefono", "direccion")


class Proveedor(db.Model):
    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    identificacion_tributaria = db.Column(db.String, nullable=False, unique=True)
    razon_social = db.Column(db.String, nullable=False)
    contacto = db.Column(db.String)
    correo = db.Column(db.String)
    telefono = db.Column(db.String)
    direccion = db.Column(db.String)
    activo = db.Column(db.Boolean, nullable=False, default=True)

    def json(self):
        return {campo: getattr(self, campo) for campo in ("id", *CAMPOS, "activo")}


class ProveedorProducto(db.Model):
    """Relacion N:M entre proveedores y productos. `producto_id` es una referencia logica a ms-productos."""
    __tablename__ = "proveedor_producto"

    proveedor_id = db.Column(db.String(36), db.ForeignKey("proveedor.id"), primary_key=True)
    producto_id = db.Column(db.String(36), primary_key=True)
    creado_en = db.Column(db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc))

    def json(self):
        return {"producto_id": self.producto_id, "creado_en": self.creado_en.isoformat()}


with app.app_context():
    db.create_all()


def error(codigo, mensaje, estado):
    return {"codigo": codigo, "mensaje": mensaje}, estado


import json as _json
import sys as _sys
import time as _time
import uuid as _uuid
from datetime import datetime as _dt, timezone as _tz
from flask import g as _g

@app.before_request
def _sisinv_log_before():
    _g._inicio = _time.perf_counter()
    _g._request_id = request.headers.get("X-Request-Id") or str(_uuid.uuid4())

@app.after_request
def _sisinv_log_after(response):
    duracion_ms = round((_time.perf_counter() - getattr(_g, "_inicio", _time.perf_counter())) * 1000, 2)
    req_id = getattr(_g, "_request_id", str(_uuid.uuid4()))
    response.headers["X-Request-Id"] = req_id
    registro = {
        "timestamp": _dt.now(_tz.utc).isoformat(),
        "service": "ms-proveedores",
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

@app.before_request
def verificar_acceso():
    clave = os.getenv("JWT_SECRET")
    if not clave:
        return error("CONFIGURACION", "Falta configurar JWT_SECRET.", 503)
    auth = request.authorization
    if not auth or auth.type.lower() != "bearer" or not auth.token:
        return error("NO_AUTENTICADO", "Se requiere un token.", 401)
    try:
        datos = jwt.decode(auth.token, clave, algorithms=["HS256"], options={"require": ["exp", "sub"]})
    except jwt.InvalidTokenError:
        return error("NO_AUTENTICADO", "Token inválido o vencido.", 401)
    if request.method in {"POST", "PUT", "PATCH", "DELETE"} and str(datos.get("rol_id")) != "1":
        return error("SIN_PERMISO", "Se requiere el rol de administrador.", 403)


@app.errorhandler(404)
def no_encontrado(_):
    return error("RECURSO_NO_ENCONTRADO", "Recurso no encontrado.", 404)


@app.get(RUTA)
def listar():
    buscar = request.args.get("buscar", "").strip()
    producto_id = request.args.get("producto_id", "").strip()
    consulta = db.select(Proveedor).where(Proveedor.activo.is_(True))
    if producto_id:
        consulta = consulta.where(
            Proveedor.id.in_(db.select(ProveedorProducto.proveedor_id).where(ProveedorProducto.producto_id == producto_id))
        )
    if buscar:
        consulta = consulta.where(
            Proveedor.razon_social.contains(buscar, autoescape=True)
            | Proveedor.identificacion_tributaria.contains(buscar, autoescape=True)
        )
    return [p.json() for p in db.session.scalars(consulta.order_by(Proveedor.razon_social))]


@app.get(RUTA + "/<identificador>")
def consultar(identificador):
    return db.get_or_404(Proveedor, identificador).json()


@app.post(RUTA)
@app.patch(RUTA + "/<identificador>")
def guardar(identificador=None):
    datos = request.get_json(silent=True)
    if not isinstance(datos, dict) or not datos or datos.keys() - set(CAMPOS):
        return error("DATOS_INVALIDOS", "Revisa los campos del proveedor.", 400)
    for campo, valor in datos.items():
        if not isinstance(valor, str) or not valor.strip():
            return error("DATOS_INVALIDOS", f"Revisa el campo {campo}.", 400)
        datos[campo] = valor.strip()
    if "correo" in datos and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", datos["correo"]):
        return error("DATOS_INVALIDOS", "Correo inválido.", 400)
    if identificador is None:
        if not {"razon_social", "identificacion_tributaria"} <= datos.keys():
            return error("DATOS_INVALIDOS", "Faltan la razón social o la identificación tributaria.", 400)
        proveedor = Proveedor(**datos)
        db.session.add(proveedor)
    else:
        proveedor = db.get_or_404(Proveedor, identificador)
        for campo, valor in datos.items():
            setattr(proveedor, campo, valor)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return error("DUPLICADO", "La identificación tributaria ya existe.", 409)
    return proveedor.json(), 201 if identificador is None else 200


@app.delete(RUTA + "/<identificador>")
def dar_de_baja(identificador):
    proveedor = db.get_or_404(Proveedor, identificador)
    proveedor.activo = False
    db.session.commit()
    return "", 204


def validar_producto(producto_id):
    """Comprueba en ms-productos que el producto exista y este activo. Devuelve (None, respuesta_de_error) si falla."""
    try:
        respuesta = requests.get(
            f"{MS_PRODUCTOS_URL}/api/productos/{producto_id}",
            headers={"Accept": "application/json", "X-Request-Id": getattr(_g, "_request_id", "")},
            timeout=TIMEOUT_PRODUCTOS,
        )
    except requests.RequestException:
        return error("SERVICIO_NO_DISPONIBLE", "No se pudo consultar el servicio de productos.", 503)
    if respuesta.status_code == 404:
        return error("PRODUCTO_NO_EXISTE", "El producto indicado no existe.", 422)
    if not respuesta.ok:
        return error("SERVICIO_NO_DISPONIBLE", "El servicio de productos respondió con un error.", 502)
    if not respuesta.json().get("activo", True):
        return error("PRODUCTO_INACTIVO", "El producto está dado de baja.", 422)
    return None


@app.get(RUTA + "/<identificador>/productos")
def listar_productos(identificador):
    proveedor = db.get_or_404(Proveedor, identificador)
    asociaciones = db.session.scalars(
        db.select(ProveedorProducto).where(ProveedorProducto.proveedor_id == proveedor.id).order_by(ProveedorProducto.creado_en)
    )
    return [a.json() for a in asociaciones]


@app.post(RUTA + "/<identificador>/productos")
def asociar_producto(identificador):
    proveedor = db.get_or_404(Proveedor, identificador)
    datos = request.get_json(silent=True)
    producto_id = datos.get("producto_id") if isinstance(datos, dict) else None
    if not isinstance(producto_id, str) or not producto_id.strip():
        return error("DATOS_INVALIDOS", "Falta el campo producto_id.", 400)
    producto_id = producto_id.strip()
    if not proveedor.activo:
        return error("PROVEEDOR_INACTIVO", "El proveedor está dado de baja.", 409)
    if db.session.get(ProveedorProducto, (proveedor.id, producto_id)):
        return error("DUPLICADO", "El producto ya está asociado a este proveedor.", 409)
    fallo = validar_producto(producto_id)
    if fallo:
        return fallo
    asociacion = ProveedorProducto(proveedor_id=proveedor.id, producto_id=producto_id)
    db.session.add(asociacion)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return error("DUPLICADO", "El producto ya está asociado a este proveedor.", 409)
    return asociacion.json(), 201


@app.delete(RUTA + "/<identificador>/productos/<producto_id>")
def desasociar_producto(identificador, producto_id):
    proveedor = db.get_or_404(Proveedor, identificador)
    asociacion = db.session.get(ProveedorProducto, (proveedor.id, producto_id))
    if not asociacion:
        return error("RECURSO_NO_ENCONTRADO", "El producto no está asociado a este proveedor.", 404)
    db.session.delete(asociacion)
    db.session.commit()
    return "", 204


if __name__ == "__main__":
    app.run(port=8003)
