<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\IdentificaUsuario;
use App\Services\InventarioService;
use Illuminate\Database\QueryException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\Rule;

class InventarioController extends Controller
{
    use IdentificaUsuario;

    public function __construct(private readonly InventarioService $inventario)
    {
    }

    public function crearBodega(Request $request): JsonResponse
    {
        $datos = $request->validate(['nombre' => 'required|string|max:255|unique:bodegas']);
        $id = DB::table('bodegas')->insertGetId($datos);

        return response()->json(['id' => $id, 'nombre' => $datos['nombre']], 201);
    }

    public function listarBodegas(): JsonResponse
    {
        return response()->json(DB::table('bodegas')->orderBy('nombre')->get());
    }

    public function mostrarBodega(int $bodega): JsonResponse
    {
        $fila = DB::table('bodegas')->where('id', $bodega)->first();
        abort_unless($fila, 404, 'Bodega no encontrada.');

        $resumen = DB::table('existencias')->where('bodega_id', $bodega)->where('cantidad', '>', 0)
            ->selectRaw('count(*) as productos, coalesce(sum(cantidad), 0) as unidades')->first();

        return response()->json([
            'id' => $fila->id,
            'nombre' => $fila->nombre,
            'productos_con_stock' => (int) $resumen->productos,
            'unidades_totales' => (int) $resumen->unidades,
        ]);
    }

    public function renombrarBodega(Request $request, int $bodega): JsonResponse
    {
        abort_unless(DB::table('bodegas')->where('id', $bodega)->exists(), 404, 'Bodega no encontrada.');
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:255', Rule::unique('bodegas', 'nombre')->ignore($bodega)],
        ]);

        DB::table('bodegas')->where('id', $bodega)->update($datos);

        return response()->json(['id' => $bodega, 'nombre' => $datos['nombre']]);
    }

    /** Solo se elimina una bodega sin historial; si ya tuvo movimientos, recepciones o traslados se conserva. */
    public function eliminarBodega(int $bodega): JsonResponse
    {
        abort_unless(DB::table('bodegas')->where('id', $bodega)->exists(), 404, 'Bodega no encontrada.');

        try {
            DB::transaction(function () use ($bodega) {
                DB::table('existencias')->where('bodega_id', $bodega)->where('cantidad', 0)->delete();
                DB::table('bodegas')->where('id', $bodega)->delete();
            });
        } catch (QueryException $e) {
            if ($e->getCode() !== '23000') {
                throw $e;
            }

            return response()->json(['error' => 'No se puede eliminar una bodega con stock o historial.'], 409);
        }

        return response()->json(['mensaje' => 'Bodega eliminada']);
    }

    /** Stock de todos los productos de una bodega. Con ?con_stock=true omite los que estan en cero. */
    public function stockDeBodega(Request $request, int $bodega): JsonResponse
    {
        abort_unless(DB::table('bodegas')->where('id', $bodega)->exists(), 404, 'Bodega no encontrada.');

        $filas = DB::table('existencias')->where('bodega_id', $bodega)
            ->when($request->boolean('con_stock'), fn ($q) => $q->where('cantidad', '>', 0))
            ->orderBy('producto_id')->get()
            ->map(fn ($e) => [
                'producto_id' => $e->producto_id,
                'stock' => (int) $e->cantidad,
                'stock_minimo' => (int) $e->stock_minimo,
                'alerta_stock_bajo' => $e->cantidad < $e->stock_minimo,
            ]);

        return response()->json(['bodega_id' => $bodega, 'productos' => $filas]);
    }

    /** Stock de un producto en cada bodega, con el total (RF05). */
    public function stockPorProducto(string $producto): JsonResponse
    {
        $bodegas = DB::table('existencias')
            ->join('bodegas', 'bodegas.id', '=', 'existencias.bodega_id')
            ->where('existencias.producto_id', $producto)
            ->orderBy('bodegas.nombre')
            ->get(['existencias.bodega_id', 'bodegas.nombre as bodega', 'existencias.cantidad as stock', 'existencias.stock_minimo'])
            ->map(fn ($b) => [
                'bodega_id' => $b->bodega_id,
                'bodega' => $b->bodega,
                'stock' => (int) $b->stock,
                'stock_minimo' => (int) $b->stock_minimo,
                'alerta_stock_bajo' => $b->stock < $b->stock_minimo,
            ]);

        return response()->json([
            'producto_id' => $producto,
            'stock_total' => (int) $bodegas->sum('stock'),
            'bodegas' => $bodegas,
        ]);
    }

    /**
     * Historial auditable de movimientos (RF10), del mas reciente al mas antiguo.
     * Filtros: bodega_id, producto_id, tipo, usuario_id, desde, hasta. Paginacion: limite (max 500) y pagina.
     */
    public function movimientos(Request $request): JsonResponse
    {
        $f = $request->validate([
            'bodega_id' => 'nullable|integer|min:1',
            'producto_id' => 'nullable|uuid',
            'usuario_id' => 'nullable|uuid',
            'tipo' => ['nullable', Rule::in(InventarioService::TIPOS)],
            'desde' => 'nullable|date',
            'hasta' => 'nullable|date|after_or_equal:desde',
            'limite' => 'nullable|integer|min:1|max:500',
            'pagina' => 'nullable|integer|min:1',
        ]);

        $consulta = DB::table('movimientos')
            ->when($f['bodega_id'] ?? null, fn ($q, $v) => $q->where('bodega_id', $v))
            ->when($f['producto_id'] ?? null, fn ($q, $v) => $q->where('producto_id', $v))
            ->when($f['usuario_id'] ?? null, fn ($q, $v) => $q->where('usuario_id', $v))
            ->when($f['tipo'] ?? null, fn ($q, $v) => $q->where('tipo', $v))
            ->when($f['desde'] ?? null, fn ($q, $v) => $q->where('created_at', '>=', $v))
            // Una fecha sin hora ("2026-12-11") incluye todo ese dia.
            ->when($f['hasta'] ?? null, fn ($q, $v) => $q->where('created_at', '<=', strlen($v) <= 10 ? $v . ' 23:59:59' : $v));

        $limite = (int) ($f['limite'] ?? 100);
        $pagina = (int) ($f['pagina'] ?? 1);
        $total = (clone $consulta)->count();

        $movimientos = $consulta->orderByDesc('id')->forPage($pagina, $limite)->get()
            ->map(fn ($m) => $this->movimientoParaRespuesta($m));

        return response()->json([
            'total' => $total,
            'pagina' => $pagina,
            'limite' => $limite,
            'movimientos' => $movimientos,
        ]);
    }

    public function registrarEntrada(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'bodega_id' => 'required|integer|exists:bodegas,id',
            'producto_id' => 'required|uuid',
            'cantidad' => 'required|integer|min:1|max:2147483647',
        ]);

        if ($error = $this->verificarProducto($datos['producto_id'])) {
            return $error;
        }

        $resultado = $this->inventario->mover(
            $datos['bodega_id'], $datos['producto_id'], $datos['cantidad'],
            InventarioService::ENTRADA, usuario: $this->usuario($request),
        );

        return response()->json($this->respuestaMovimiento($datos, $resultado), 201);
    }

    public function registrarSalida(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'bodega_id' => 'required|integer|exists:bodegas,id',
            'producto_id' => 'required|uuid',
            'cantidad' => 'required|integer|min:1|max:2147483647',
            'motivo' => 'nullable|string|max:255',
        ]);

        $resultado = $this->inventario->mover(
            $datos['bodega_id'], $datos['producto_id'], -$datos['cantidad'],
            InventarioService::SALIDA, $datos['motivo'] ?? null, usuario: $this->usuario($request),
        );

        return response()->json($this->respuestaMovimiento($datos, $resultado), 201);
    }

    /** Ajuste por conteo fisico: `cantidad_real` es el saldo que debe quedar. */
    public function registrarAjuste(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'bodega_id' => 'required|integer|exists:bodegas,id',
            'producto_id' => 'required|uuid',
            'cantidad_real' => 'required|integer|min:0|max:2147483647',
            'motivo' => 'required|string|max:255',
        ]);

        $existe = DB::table('existencias')
            ->where(['bodega_id' => $datos['bodega_id'], 'producto_id' => $datos['producto_id']])->exists();
        if (! $existe && $datos['cantidad_real'] > 0 && ($error = $this->verificarProducto($datos['producto_id']))) {
            return $error;
        }

        $resultado = $this->inventario->ajustarA(
            $datos['bodega_id'], $datos['producto_id'], $datos['cantidad_real'], $datos['motivo'], $this->usuario($request),
        );

        return response()->json($this->respuestaMovimiento($datos, $resultado), 201);
    }

    /** Devolucion de un cliente (reingresa stock) o hacia un proveedor (descuenta stock). */
    public function registrarDevolucion(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'tipo' => 'required|in:CLIENTE,PROVEEDOR',
            'bodega_id' => 'required|integer|exists:bodegas,id',
            'producto_id' => 'required|uuid',
            'cantidad' => 'required|integer|min:1|max:2147483647',
            'motivo' => 'required|string|max:255',
            'referencia' => 'nullable|string|max:80',
        ]);

        $deCliente = $datos['tipo'] === 'CLIENTE';
        if ($deCliente && ($error = $this->verificarProducto($datos['producto_id']))) {
            return $error;
        }

        $resultado = $this->inventario->mover(
            $datos['bodega_id'], $datos['producto_id'],
            $deCliente ? $datos['cantidad'] : -$datos['cantidad'],
            $deCliente ? InventarioService::DEVOLUCION_CLIENTE : InventarioService::DEVOLUCION_PROVEEDOR,
            $datos['motivo'], $datos['referencia'] ?? null, $this->usuario($request),
        );

        return response()->json($this->respuestaMovimiento($datos, $resultado), 201);
    }

    public function recibirOrden(Request $request): JsonResponse
    {
        $clave = config('services.ordenes.clave');
        abort_unless($clave && hash_equals($clave, $request->header('X-Ordenes-Key', '')), 403);

        $datos = $request->validate([
            'orden_id' => 'required|uuid',
            'recepcion_id' => 'nullable|uuid',
            'bodega_id' => 'required|integer|exists:bodegas,id',
            'detalles' => 'required|array|min:1',
            'detalles.*.producto_id' => 'required|uuid|distinct',
            'detalles.*.cantidad' => 'required|integer|min:1|max:2147483647',
        ]);

        return DB::transaction(function () use ($datos, $request) {
            // Cada entrega de una orden tiene su recepcion_id; sin el, la orden se recibe de una sola vez.
            $recepcion = [
                'recepcion_id' => $datos['recepcion_id'] ?? $datos['orden_id'],
                'orden_id' => $datos['orden_id'],
                'bodega_id' => $datos['bodega_id'],
                'huella' => hash('sha256', json_encode($datos['detalles'])),
            ];
            if (! DB::table('recepciones')->insertOrIgnore($recepcion)) {
                abort_unless(DB::table('recepciones')->where($recepcion)->exists(), 409, 'La recepción ya tiene otros datos.');
                return response()->json(['orden_id' => $datos['orden_id']]);
            }

            // Se ordena por producto para bloquear siempre en el mismo orden y evitar deadlocks entre recepciones.
            $detalles = collect($datos['detalles'])->sortBy('producto_id');
            foreach ($detalles as $detalle) {
                $this->inventario->mover(
                    $datos['bodega_id'], $detalle['producto_id'], $detalle['cantidad'],
                    InventarioService::ENTRADA,
                    motivo: 'Recepción de orden de compra',
                    referencia: 'orden:' . $datos['orden_id'],
                    usuario: $this->usuario($request),
                );
            }

            return response()->json(['orden_id' => $datos['orden_id']], 201);
        });
    }

    public function stock(int $bodega, string $producto): JsonResponse
    {
        abort_unless(DB::table('bodegas')->where('id', $bodega)->exists(), 404, 'Bodega no encontrada.');

        $existencia = DB::table('existencias')->where('bodega_id', $bodega)->where('producto_id', $producto)->first();
        $stock = (int) ($existencia->cantidad ?? 0);
        $minimo = (int) ($existencia->stock_minimo ?? 0);

        return response()->json([
            'bodega_id' => $bodega,
            'producto_id' => $producto,
            'stock' => $stock,
            'stock_minimo' => $minimo,
            'alerta_stock_bajo' => $stock < $minimo,
        ]);
    }

    /** Configura el umbral de stock minimo de un producto en una bodega (RF09). */
    public function fijarStockMinimo(Request $request, int $bodega, string $producto): JsonResponse
    {
        abort_unless(DB::table('bodegas')->where('id', $bodega)->exists(), 404, 'Bodega no encontrada.');
        $datos = $request->validate(['stock_minimo' => 'required|integer|min:0|max:2147483647']);

        $filtro = ['bodega_id' => $bodega, 'producto_id' => $producto];
        if (! DB::table('existencias')->where($filtro)->exists()) {
            if ($error = $this->verificarProducto($producto)) {
                return $error;
            }
            DB::table('existencias')->insertOrIgnore($filtro + ['cantidad' => 0, 'created_at' => now(), 'updated_at' => now()]);
        }
        DB::table('existencias')->where($filtro)->update(['stock_minimo' => $datos['stock_minimo'], 'updated_at' => now()]);

        return $this->stock($bodega, $producto);
    }

    /** Productos por debajo de su stock minimo, los mas urgentes primero. Filtro opcional: bodega_id. */
    public function alertas(Request $request): JsonResponse
    {
        $filtros = $request->validate(['bodega_id' => 'nullable|integer|min:1']);

        $alertas = DB::table('existencias')
            ->join('bodegas', 'bodegas.id', '=', 'existencias.bodega_id')
            ->whereColumn('existencias.cantidad', '<', 'existencias.stock_minimo')
            ->when($filtros['bodega_id'] ?? null, fn ($q, $id) => $q->where('existencias.bodega_id', $id))
            ->selectRaw('existencias.bodega_id, bodegas.nombre as bodega, existencias.producto_id, existencias.cantidad as stock, existencias.stock_minimo, (existencias.stock_minimo - existencias.cantidad) as faltante')
            ->orderByDesc('faltante')
            ->limit(500)
            ->get();

        return response()->json($alertas);
    }

    public function kardex(int $bodega, string $producto): JsonResponse
    {
        abort_unless(DB::table('bodegas')->where('id', $bodega)->exists(), 404, 'Bodega no encontrada.');

        $movimientos = DB::table('movimientos')
            ->where('bodega_id', $bodega)
            ->where('producto_id', $producto)
            ->orderBy('id')
            ->get()
            ->map(fn ($m) => $this->movimientoParaRespuesta($m));

        return response()->json([
            'bodega_id' => $bodega,
            'producto_id' => $producto,
            'saldo_actual' => (int) ($movimientos->last()['saldo_posterior'] ?? 0),
            'movimientos' => $movimientos,
        ]);
    }

    private function movimientoParaRespuesta(object $m): array
    {
        return [
            'id' => $m->id,
            'bodega_id' => $m->bodega_id,
            'producto_id' => $m->producto_id,
            'tipo_movimiento' => $m->tipo,
            'cantidad_delta' => (int) $m->cantidad_delta,
            'saldo_posterior' => (int) $m->saldo_posterior,
            'motivo' => $m->motivo,
            'referencia' => $m->referencia,
            'usuario_id' => $m->usuario_id,
            'fecha' => $m->created_at,
        ];
    }

    private function respuestaMovimiento(array $datos, array $resultado): array
    {
        return ['id' => $resultado['movimiento_id']] + $datos + [
            'saldo' => $resultado['saldo'],
            'alerta_stock_bajo' => $resultado['alerta'],
        ];
    }

    /** Comprueba en ms-productos que el producto exista. Devuelve la respuesta de error, o null si todo esta bien. */
    private function verificarProducto(string $productoId): ?JsonResponse
    {
        try {
            $producto = Http::baseUrl(config('services.productos.url'))->timeout(3)
                ->withHeaders(array_filter(['X-Request-Id' => request()->header('X-Request-Id')]))
                ->get('/api/productos/' . $productoId);
        } catch (ConnectionException) {
            return response()->json(['error' => 'Productos no responde.'], 503);
        }

        if ($producto->notFound()) {
            return response()->json(['error' => 'El producto no existe.'], 422);
        }
        if (! $producto->successful()) {
            return response()->json(['error' => 'No se pudo verificar el producto.'], 502);
        }
        if ($producto->json('activo') === false) {
            return response()->json(['error' => 'El producto está dado de baja.'], 422);
        }

        return null;
    }
}
