<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class ReporteController extends Controller
{
    /**
     * RF11.1 - Reporte de existencias actuales por bodega y producto,
     * incluyendo alertas de stock bajo y quiebres de stock.
     */
    public function existencias(Request $request): JsonResponse
    {
        $filtros = $request->validate([
            'bodega_id' => 'nullable|integer|min:1',
            'solo_con_stock' => 'nullable|boolean',
            'alerta_bajo' => 'nullable|boolean',
        ]);

        $catalogo = $this->obtenerCatalogo($request);
        if ($catalogo === null) {
            return $this->catalogoNoDisponible();
        }

        $filas = DB::table('existencias')
            ->join('bodegas', 'bodegas.id', '=', 'existencias.bodega_id')
            ->when($filtros['bodega_id'] ?? null, fn ($q, $id) => $q->where('existencias.bodega_id', $id))
            ->when($request->boolean('solo_con_stock'), fn ($q) => $q->where('existencias.cantidad', '>', 0))
            ->when($request->boolean('alerta_bajo'), fn ($q) => $q->whereColumn('existencias.cantidad', '<', 'existencias.stock_minimo'))
            ->orderBy('bodegas.nombre')
            ->orderBy('existencias.producto_id')
            ->get([
                'existencias.bodega_id',
                'bodegas.nombre as bodega',
                'existencias.producto_id',
                'existencias.cantidad',
                'existencias.stock_minimo',
                'existencias.updated_at',
            ]);

        $items = $filas->map(function ($fila) use ($catalogo) {
            $prod = $catalogo[$fila->producto_id] ?? [];
            $stock = (int) $fila->cantidad;
            $minimo = (int) $fila->stock_minimo;
            $precio = (float) ($prod['precio'] ?? 0);

            return [
                'bodega_id' => (int) $fila->bodega_id,
                'bodega' => $fila->bodega,
                'producto_id' => $fila->producto_id,
                'sku' => $prod['sku'] ?? substr($fila->producto_id, 0, 8),
                'nombre' => $prod['nombre'] ?? 'Producto sin catálogo',
                'categoria' => $prod['categoria'] ?? 'Sin categoría',
                'unidad_medida' => $prod['unidad_medida'] ?? 'unidad',
                'producto_activo' => $prod['activo'] ?? null,
                'stock' => $stock,
                'stock_minimo' => $minimo,
                'precio_unitario' => $precio,
                'valor_total' => round($stock * $precio, 2),
                'quiebre_stock' => $stock === 0,
                'alerta_stock_bajo' => $stock < $minimo,
                'actualizado_en' => $fila->updated_at,
            ];
        })->values();

        return response()->json([
            'resumen' => [
                'total_registros' => $items->count(),
                'unidades_totales' => (int) $items->sum('stock'),
                'quiebres_stock' => $items->where('quiebre_stock', true)->count(),
                'alertas_stock_bajo' => $items->where('alerta_stock_bajo', true)->count(),
                'valor_total_inventario' => round((float) $items->sum('valor_total'), 2),
            ],
            'existencias' => $items,
        ]);
    }

    /**
     * RF11.2 - Valorización financiera del inventario total, por bodega y por producto.
     */
    public function valorizacion(Request $request): JsonResponse
    {
        $filtros = $request->validate([
            'bodega_id' => 'nullable|integer|min:1',
        ]);

        $catalogo = $this->obtenerCatalogo($request);
        if ($catalogo === null) {
            return $this->catalogoNoDisponible();
        }

        $filas = DB::table('existencias')
            ->join('bodegas', 'bodegas.id', '=', 'existencias.bodega_id')
            ->where('existencias.cantidad', '>', 0)
            ->when($filtros['bodega_id'] ?? null, fn ($q, $id) => $q->where('existencias.bodega_id', $id))
            ->get([
                'existencias.bodega_id',
                'bodegas.nombre as bodega',
                'existencias.producto_id',
                'existencias.cantidad',
            ]);

        $detalle = $filas->map(function ($fila) use ($catalogo) {
            $prod = $catalogo[$fila->producto_id] ?? [];
            $stock = (int) $fila->cantidad;
            $precio = (float) ($prod['precio'] ?? 0);
            $valor = round($stock * $precio, 2);

            return [
                'bodega_id' => (int) $fila->bodega_id,
                'bodega' => $fila->bodega,
                'producto_id' => $fila->producto_id,
                'sku' => $prod['sku'] ?? substr($fila->producto_id, 0, 8),
                'nombre' => $prod['nombre'] ?? 'Producto sin catálogo',
                'categoria' => $prod['categoria'] ?? 'Sin categoría',
                'producto_activo' => $prod['activo'] ?? null,
                'stock' => $stock,
                'precio_unitario' => $precio,
                'valor_total' => $valor,
            ];
        })->sortByDesc('valor_total')->values();

        $valorTotalGlobal = round((float) $detalle->sum('valor_total'), 2);

        $porBodega = $detalle->groupBy('bodega_id')->map(function ($grupo) use ($valorTotalGlobal) {
            $primero = $grupo->first();
            $valorBodega = round((float) $grupo->sum('valor_total'), 2);

            return [
                'bodega_id' => $primero['bodega_id'],
                'bodega' => $primero['bodega'],
                'skus_con_stock' => $grupo->count(),
                'unidades' => (int) $grupo->sum('stock'),
                'valor_total' => $valorBodega,
                'participacion_porcentaje' => $valorTotalGlobal > 0
                    ? round(($valorBodega / $valorTotalGlobal) * 100, 2)
                    : 0.0,
            ];
        })->sortByDesc('valor_total')->values();

        return response()->json([
            'resumen' => [
                'valor_inventario_total' => $valorTotalGlobal,
                'unidades_totales' => (int) $detalle->sum('stock'),
                'skus_valorizados' => $detalle->count(),
                'bodegas_activas' => $porBodega->count(),
            ],
            'por_bodega' => $porBodega,
            'detalle' => $detalle,
        ]);
    }

    /**
     * RF11.3 - Índice de rotación de inventario por producto en una ventana de días.
     */
    public function rotacion(Request $request): JsonResponse
    {
        $filtros = $request->validate([
            'dias' => 'nullable|integer|min:1|max:365',
            'bodega_id' => 'nullable|integer|min:1',
        ]);

        $dias = (int) ($filtros['dias'] ?? 30);
        $bodegaId = $filtros['bodega_id'] ?? null;
        $desde = now()->subDays($dias);

        // La rotacion no usa precios: sin catalogo sigue siendo calculable, pero sin nombres ni categorias.
        $catalogo = $this->obtenerCatalogo($request);
        $advertencia = $catalogo === null ? 'Catálogo de productos no disponible: se omiten nombres y categorías.' : null;
        $catalogo ??= [];

        $stocks = DB::table('existencias')
            ->when($bodegaId, fn ($q, $id) => $q->where('bodega_id', $id))
            ->selectRaw('producto_id, coalesce(sum(cantidad), 0) as stock_actual')
            ->groupBy('producto_id')
            ->pluck('stock_actual', 'producto_id');

        $movs = DB::table('movimientos')
            ->where('created_at', '>=', $desde)
            ->when($bodegaId, fn ($q, $id) => $q->where('bodega_id', $id))
            ->get(['producto_id', 'tipo', 'cantidad_delta']);

        $agrupados = [];
        foreach ($movs as $m) {
            $pid = $m->producto_id;
            $agrupados[$pid] ??= ['entradas' => 0, 'salidas' => 0, 'traslados' => 0, 'ajustes' => 0];
            $delta = (int) $m->cantidad_delta;

            if (in_array($m->tipo, ['ENTRADA', 'DEVOLUCION_CLIENTE'], true)) {
                $agrupados[$pid]['entradas'] += max(0, $delta);
            } elseif (in_array($m->tipo, ['SALIDA', 'DEVOLUCION_PROVEEDOR'], true)) {
                $agrupados[$pid]['salidas'] += abs($delta);
            } elseif (in_array($m->tipo, ['TRASLADO_SALIDA', 'TRASLADO_ENTRADA'], true)) {
                $agrupados[$pid]['traslados'] += abs($delta);
            } elseif ($m->tipo === 'AJUSTE') {
                $agrupados[$pid]['ajustes'] += 1;
            }
        }

        $todosIds = collect(array_keys($catalogo))
            ->merge($stocks->keys())
            ->merge(array_keys($agrupados))
            ->unique();

        $productos = $todosIds->map(function ($pid) use ($catalogo, $stocks, $agrupados) {
            $prod = $catalogo[$pid] ?? [];
            $stockActual = (int) ($stocks[$pid] ?? 0);
            $m = $agrupados[$pid] ?? ['entradas' => 0, 'salidas' => 0, 'traslados' => 0, 'ajustes' => 0];
            $salidas = (int) $m['salidas'];

            $indice = $stockActual > 0
                ? round($salidas / $stockActual, 2)
                : ($salidas > 0 ? (float) $salidas : 0.0);

            $clasificacion = match (true) {
                $indice >= 1.0 => 'ALTA',
                $indice >= 0.3 => 'MEDIA',
                $indice > 0.0 => 'BAJA',
                default => 'SIN_MOVIMIENTO',
            };

            return [
                'producto_id' => $pid,
                'sku' => $prod['sku'] ?? substr((string) $pid, 0, 8),
                'nombre' => $prod['nombre'] ?? 'Producto sin catálogo',
                'categoria' => $prod['categoria'] ?? 'Sin categoría',
                'stock_actual' => $stockActual,
                'entradas' => (int) $m['entradas'],
                'salidas' => $salidas,
                'traslados' => (int) $m['traslados'],
                'ajustes' => (int) $m['ajustes'],
                'indice_rotacion' => $indice,
                'clasificacion' => $clasificacion,
            ];
        })->sortByDesc(fn ($p) => [$p['indice_rotacion'], $p['salidas']])->values();

        return response()->json(array_filter([
            'advertencia' => $advertencia,
            'periodo_dias' => $dias,
            'resumen' => [
                'indice_rotacion_promedio' => round((float) ($productos->avg('indice_rotacion') ?? 0), 2),
                'entradas_totales' => (int) $productos->sum('entradas'),
                'salidas_totales' => (int) $productos->sum('salidas'),
                'productos_alta_rotacion' => $productos->where('clasificacion', 'ALTA')->count(),
                'productos_sin_movimiento' => $productos->where('clasificacion', 'SIN_MOVIMIENTO')->count(),
            ],
            'productos' => $productos,
        ], fn ($valor) => $valor !== null));
    }

    /** Respuesta de error cuando no se pueden obtener los precios: es preferible fallar a informar valores en cero. */
    private function catalogoNoDisponible(): JsonResponse
    {
        return response()->json([
            'error' => 'No se pudo consultar el catálogo de productos; el reporte no se puede valorar.',
        ], 503);
    }

    /**
     * Catalogo de productos indexado por id, o null si ms-productos no responde o devuelve un error.
     * Devolver un arreglo vacio en ese caso hacia que los reportes mostraran precios en cero sin avisar.
     */
    private function obtenerCatalogo(Request $request): ?array
    {
        try {
            $headers = ['Accept' => 'application/json'];
            if ($auth = $request->header('Authorization')) {
                $headers['Authorization'] = $auth;
            }
            if ($reqId = $request->header('X-Request-Id')) {
                $headers['X-Request-Id'] = $reqId;
            }

            $resp = Http::baseUrl(config('services.productos.url'))
                ->withHeaders($headers)
                ->timeout(3)
                // El catalogo por defecto solo trae productos activos; uno dado de baja puede conservar stock.
                ->get('/api/productos', ['activo' => 'all']);

            if (! $resp->successful()) {
                return null;
            }

            $data = $resp->json();
            $lista = is_array($data) && array_is_list($data)
                ? $data
                : ($data['productos'] ?? $data['data'] ?? []);

            $mapa = [];
            foreach ($lista as $item) {
                if (isset($item['id'])) {
                    $mapa[$item['id']] = $item;
                }
            }

            return $mapa;
        } catch (\Throwable) {
            return null;
        }
    }
}
