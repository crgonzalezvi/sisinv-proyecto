"""Escenarios de inventario, traslados y reportes (RNF06 y RNF11).

Cada usuario de Locust trabaja con su propio producto y su propia bodega de destino, para medir el endpoint
y no la contención entre usuarios. Las solicitudes de preparación (requests) quedan fuera de las métricas.
Requiere TEST_TOKEN (administrador) y TEST_BODEGA_ID (bodega de origen existente).
"""
import os
from uuid import uuid4

import requests
from locust import HttpUser, between, tag, task

INVENTARIO = "/api/inventario"
REPORTES = "/api/reportes"
STOCK_INICIAL = 1_000_000


class Inventario(HttpUser):
    wait_time = between(0.5, 1.5)

    def on_start(self):
        token = os.environ["TEST_TOKEN"]
        self.client.headers["Authorization"] = f"Bearer {token}"
        self.setup = requests.Session()
        self.setup.headers["Authorization"] = f"Bearer {token}"
        self.bodega = int(os.environ["TEST_BODEGA_ID"])
        self.destino = self.preparar(f"{INVENTARIO}/bodegas", {"nombre": uuid4().hex})["id"]
        self.producto = self.preparar(
            "/api/productos", {"sku": uuid4().hex, "nombre": "Prueba de inventario", "precio": 10}
        )["producto"]["id"]
        self.preparar(f"{INVENTARIO}/entradas", {
            "bodega_id": self.bodega, "producto_id": self.producto, "cantidad": STOCK_INICIAL,
        })
        self.ajustes = 0

    def on_stop(self):
        self.setup.close()

    def preparar(self, ruta, datos):
        respuesta = self.setup.post(self.host.rstrip("/") + ruta, json=datos, timeout=15)
        respuesta.raise_for_status()
        return respuesta.json()

    def datos_traslado(self):
        return {
            "bodega_origen_id": self.bodega,
            "bodega_destino_id": self.destino,
            "detalles": [{"producto_id": self.producto, "cantidad": 1}],
        }

    @tag("salida")
    @task
    def salida(self):
        self.client.post(f"{INVENTARIO}/salidas", json={
            "bodega_id": self.bodega, "producto_id": self.producto, "cantidad": 1, "motivo": "Prueba de rendimiento",
        }, name="POST /inventario/salidas")

    @tag("ajuste")
    @task
    def ajuste(self):
        # Cada ajuste deja un saldo distinto del anterior; si no, el servicio responde 422 "sin cambios".
        self.ajustes += 1
        self.client.post(f"{INVENTARIO}/ajustes", json={
            "bodega_id": self.bodega, "producto_id": self.producto,
            "cantidad_real": STOCK_INICIAL // 2 + self.ajustes, "motivo": "Conteo de prueba",
        }, name="POST /inventario/ajustes")

    @tag("devolucion")
    @task
    def devolucion(self):
        self.client.post(f"{INVENTARIO}/devoluciones", json={
            "tipo": "CLIENTE", "bodega_id": self.bodega, "producto_id": self.producto,
            "cantidad": 1, "motivo": "Devolución de prueba",
        }, name="POST /inventario/devoluciones")

    @tag("traslado_planificar")
    @task
    def traslado_planificar(self):
        self.client.post(f"{INVENTARIO}/traslados", json=self.datos_traslado(), name="POST /inventario/traslados")

    @tag("traslado_ejecutar")
    @task
    def traslado_ejecutar(self):
        traslado = self.preparar(f"{INVENTARIO}/traslados", self.datos_traslado())["id"]
        self.client.post(f"{INVENTARIO}/traslados/{traslado}/ejecutar", name="POST /inventario/traslados/{id}/ejecutar")

    @tag("alertas")
    @task
    def alertas(self):
        self.client.get(f"{INVENTARIO}/alertas", name="GET /inventario/alertas")

    @tag("movimientos")
    @task
    def movimientos(self):
        self.client.get(f"{INVENTARIO}/movimientos?limite=50", name="GET /inventario/movimientos")

    @tag("reporte_existencias")
    @task
    def reporte_existencias(self):
        self.client.get(f"{REPORTES}/existencias", name="GET /reportes/existencias")

    @tag("reporte_valorizacion")
    @task
    def reporte_valorizacion(self):
        self.client.get(f"{REPORTES}/valorizacion", name="GET /reportes/valorizacion")

    @tag("reporte_rotacion")
    @task
    def reporte_rotacion(self):
        self.client.get(f"{REPORTES}/rotacion?dias=30", name="GET /reportes/rotacion")
