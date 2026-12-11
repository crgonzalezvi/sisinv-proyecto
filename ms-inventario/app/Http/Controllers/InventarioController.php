<?php

namespace App\Http\Controllers;

use App\Services\InventarioService;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class InventarioController extends Controller
{
    public function __construct(private readonly InventarioService $inventario)
    {
    }

    public function crearBodega(Request $request): JsonResponse
    {
        $datos = $request->validate(['nombre' => 'required|string|max:255|unique:bodegas']);
        $id = DB::table('bodegas')->insertGetId($datos);

        return response()->json(['id' => $id, 'nombre' => $datos['nombre']], 201);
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
            'bodega_id' => 'required|integer|exists:bodegas,id',
            'detalles' => 'required|array|min:1',
            'detalles.*.producto_id' => 'required|uuid|distinct',
            'detalles.*.cantidad' => 'required|integer|min:1|max:2147483647',
        ]);

        return DB::transaction(function () use ($datos, $request) {
            $recepcion = [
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
            ->map(fn ($m) => [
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
            ]);

        return response()->json([
            'bodega_id' => $bodega,
            'producto_id' => $producto,
            'saldo_actual' => (int) ($movimientos->last()['saldo_posterior'] ?? 0),
            'movimientos' => $movimientos,
        ]);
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

    /** Usuario que origina la peticion: lo informa el gateway tras validar el JWT. */
    private function usuario(Request $request): ?string
    {
        $id = $request->header('X-Usuario-Id');

        return is_string($id) && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $id) ? strtolower($id) : null;
    }
}
