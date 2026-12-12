#!/usr/bin/env bash
# Ejecuta todos los escenarios de rendimiento (RNF06 y RNF11) en los tres perfiles y regenera el dashboard.
#
#   TEST_HOST=http://localhost:8000 TEST_EMAIL=admin@example.org TEST_PASSWORD=... \
#     TEST_DURATION=30s tests/rendimiento/ejecutar_todo.sh
#
# TEST_EMAIL/TEST_PASSWORD deben ser de un administrador. Cada corrida pide un token nuevo (el JWT dura 60 min
# y la tanda completa tarda más). Si no se indican TEST_PRODUCTO_ID y TEST_BODEGA_ID, se crean los datos base.
# Otras variables: LOCUST (ruta del ejecutable), TEST_DURATION (por defecto 60s), TEST_ESCENARIOS (lista separada
# por espacios para ejecutar solo algunos).
set -eu
cd "$(dirname "$0")/../.."
: "${TEST_HOST:?Indica el gateway de pruebas}" "${TEST_EMAIL:?Indica un administrador}" "${TEST_PASSWORD:?Indica su contraseña}"
LOCUST="${LOCUST:-locust}"
DURACION="${TEST_DURATION:-60s}"
mkdir -p resultados

token() {
    curl -sf -X POST -H 'Content-Type: application/json' "$TEST_HOST/api/usuarios/login" \
        -d "{\"email\":\"$TEST_EMAIL\",\"password\":\"$TEST_PASSWORD\"}" \
        | python3 -c 'import sys, json; print(json.load(sys.stdin)["access_token"])'
}
api() { # metodo ruta [cuerpo]
    curl -sf -X "$1" -H "Authorization: Bearer $(token)" -H 'Content-Type: application/json' "$TEST_HOST$2" ${3:+-d "$3"}
}
campo() { python3 -c "import sys, json; d = json.load(sys.stdin); print($1)"; }

if [ -z "${TEST_BODEGA_ID:-}" ]; then
    TEST_BODEGA_ID=$(api POST /api/inventario/bodegas "{\"nombre\":\"Bodega de pruebas $(date +%s)\"}" | campo 'd["id"]')
fi
if [ -z "${TEST_PRODUCTO_ID:-}" ]; then
    TEST_PRODUCTO_ID=$(api POST /api/productos "{\"sku\":\"PERF-$(date +%s)\",\"nombre\":\"Producto de rendimiento\",\"precio\":10}" | campo 'd["producto"]["id"]')
    api POST /api/inventario/entradas "{\"bodega_id\":$TEST_BODEGA_ID,\"producto_id\":\"$TEST_PRODUCTO_ID\",\"cantidad\":100000}" >/dev/null
fi
export TEST_BODEGA_ID TEST_PRODUCTO_ID TEST_EMAIL TEST_PASSWORD

# archivo:escenario. Los reportes consultan todo el catalogo, asi que se miden antes de que otras pruebas lo llenen.
ESCENARIOS="
endpoints_inventario:reporte_existencias endpoints_inventario:reporte_valorizacion endpoints_inventario:reporte_rotacion
endpoints_inventario:alertas endpoints_inventario:movimientos endpoints_inventario:salida endpoints_inventario:ajuste
endpoints_inventario:devolucion endpoints_inventario:traslado_planificar endpoints_inventario:traslado_ejecutar
locustfile:login locustfile:productos locustfile:stock locustfile:kardex locustfile:entradas
endpoints_restantes:registro endpoints_restantes:producto_crear endpoints_restantes:producto_consultar
endpoints_restantes:bodega_crear endpoints_restantes:proveedores_listar endpoints_restantes:proveedor_crear
endpoints_restantes:proveedor_consultar endpoints_restantes:proveedor_editar endpoints_restantes:proveedor_baja
endpoints_restantes:orden_crear endpoints_restantes:orden_consultar endpoints_restantes:orden_recibir
"
for par in $ESCENARIOS; do
    archivo="${par%%:*}"; escenario="${par##*:}"
    if [ -n "${TEST_ESCENARIOS:-}" ] && [[ " $TEST_ESCENARIOS " != *" $escenario "* ]]; then continue; fi
    for perfil in carga estres capacidad; do
        case "$perfil" in
            carga) usuarios=5 ;;
            estres) usuarios=20 ;;
            capacidad) usuarios=40 ;;
        esac
        prefijo="resultados/${escenario}_${perfil}"
        echo ">> $escenario / $perfil ($usuarios usuarios, $DURACION)"
        TEST_TOKEN=$(token) "$LOCUST" -f "tests/rendimiento/$archivo.py" --headless --host "$TEST_HOST" \
            --tags "$escenario" -u "$usuarios" -r 5 -t "$DURACION" --csv "$prefijo" --html "$prefijo.html" \
            --only-summary >/dev/null 2>&1 || echo "   (Locust terminó con código $?; revisa $prefijo""_failures.csv)"
    done
done
python3 generar_dashboard.py
