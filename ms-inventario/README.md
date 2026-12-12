# ms-inventario

Microservicio de inventario de SisInv: bodegas, stock, movimientos, traslados y alertas. Base de datos propia: `db_inventario`.

## Modelo

| Tabla | Función |
|---|---|
| `existencias` | Saldo actual por (bodega, producto) y su `stock_minimo`. Su fila se bloquea (`SELECT … FOR UPDATE`) antes de cualquier cambio. |
| `movimientos` | Libro auditable: tipo, delta con signo, saldo posterior, motivo, referencia, usuario y fecha. Alimenta el Kardex. |
| `traslados`, `traslado_detalles` | Traslados entre bodegas y sus líneas. |
| `bodegas`, `recepciones` | Ubicaciones, y entregas de órdenes de compra ya registradas (idempotencia por `recepcion_id`). |

Todo cambio de stock pasa por `App\Services\InventarioService`, que actualiza el saldo y registra el movimiento en la misma transacción. Por eso el saldo nunca queda negativo aunque haya peticiones simultáneas (con 50 salidas concurrentes sobre 10 unidades, exactamente 10 se aceptan y 40 reciben 409).

Tipos de movimiento: `ENTRADA`, `SALIDA`, `AJUSTE`, `DEVOLUCION_CLIENTE`, `DEVOLUCION_PROVEEDOR`, `TRASLADO_SALIDA`, `TRASLADO_ENTRADA`, `TRASLADO_REVERSO`.

## Endpoints (vía gateway: `/api/inventario/...`)

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `POST entradas` | admin, operador | Entrada de stock (valida el producto en ms-productos). |
| `POST salidas` | admin, operador | Salida. `409` con `disponible` si no alcanza. |
| `POST devoluciones` | admin, operador | `tipo: CLIENTE` suma stock, `tipo: PROVEEDOR` lo resta. Exige `motivo`. |
| `POST ajustes` | **admin** | Fija el saldo según un conteo físico (`cantidad_real`). Exige `motivo`. |
| `POST traslados` | admin, operador | Planifica un traslado (no mueve stock). |
| `POST traslados/{id}/ejecutar` | admin, operador | Descarga el origen: `PENDIENTE → EN_TRANSITO`. |
| `POST traslados/{id}/confirmar` | admin, operador | Ingresa en el destino: `EN_TRANSITO → CONFIRMADO`. |
| `POST traslados/{id}/cancelar` | admin, operador | Cancela; si ya salió el stock, lo devuelve al origen. |
| `GET traslados`, `GET traslados/{id}` | todos | Filtros: `estado`, `bodega_id`. |
| `GET bodegas`, `GET bodegas/{id}` | todos | Listado y resumen de una bodega. |
| `POST bodegas`, `PATCH bodegas/{id}`, `DELETE bodegas/{id}` | **admin** | El `DELETE` solo funciona si no hay stock ni historial. |
| `GET bodegas/{id}/stock` | todos | Stock de todos los productos de la bodega. |
| `GET productos/{id}/stock` | todos | Stock de un producto en cada bodega, con total. |
| `GET bodegas/{b}/productos/{p}/stock` | todos | Stock puntual, con `stock_minimo` y `alerta_stock_bajo`. |
| `PUT bodegas/{b}/productos/{p}/stock-minimo` | **admin** | Configura el umbral. |
| `GET alertas` | todos | Productos por debajo de su mínimo (`?bodega_id=`). |
| `GET bodegas/{b}/productos/{p}/kardex` | todos | Historial de un producto en una bodega. |
| `GET movimientos` | todos | Historial global. Filtros: `bodega_id`, `producto_id`, `usuario_id`, `tipo`, `desde`, `hasta` (UTC); paginación `limite` (máx. 500) y `pagina`. |
| `POST recepciones` | interno | Solo ms-ordenes, con `X-Ordenes-Key`. Idempotente por `recepcion_id`: una orden puede recibirse en varias entregas parciales. |

## Notas

- El usuario de cada movimiento viene de la cabecera `X-Usuario-Id`, que el gateway fija a partir del JWT validado. El servicio confía en ella, así que **no debe quedar accesible sin pasar por el gateway** (hoy `docker-compose.yml` publica su puerto al host).
- Las alertas comparan `stock < stock_minimo` (estrictamente por debajo). Un `stock_minimo` de 0 desactiva la alerta.
- Un traslado en tránsito ya descontó el stock del origen y aún no lo suma al destino: durante ese lapso no cuenta en ninguna bodega.
