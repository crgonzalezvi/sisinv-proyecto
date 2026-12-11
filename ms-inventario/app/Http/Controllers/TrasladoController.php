<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\IdentificaUsuario;
use App\Services\InventarioService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Traslados entre bodegas (RF15). Ciclo de vida:
 *
 *   PENDIENTE --ejecutar--> EN_TRANSITO --confirmar--> CONFIRMADO
 *       |                        |
 *       +------ cancelar --------+--> CANCELADO (si ya salio el stock, se devuelve al origen)
 *
 * Ejecutar descarga el origen, confirmar ingresa en el destino. Cada paso es todo o nada: si falta stock
 * en alguna linea no se mueve ninguna.
 */
class TrasladoController extends Controller
{
    use IdentificaUsuario;

    private const PENDIENTE = 'PENDIENTE';
    private const EN_TRANSITO = 'EN_TRANSITO';
    private const CONFIRMADO = 'CONFIRMADO';
    private const CANCELADO = 'CANCELADO';
    private const INTENTOS_POR_DEADLOCK = 3;

    public function __construct(private readonly InventarioService $inventario)
    {
    }

    /** Planifica un traslado. No mueve stock todavia. */
    public function planificar(Request $request): JsonResponse
    {
        $datos = $request->validate([
            'bodega_origen_id' => 'required|integer|exists:bodegas,id',
            'bodega_destino_id' => 'required|integer|exists:bodegas,id|different:bodega_origen_id',
            'motivo' => 'nullable|string|max:255',
            'detalles' => 'required|array|min:1|max:200',
            'detalles.*.producto_id' => 'required|uuid|distinct',
            'detalles.*.cantidad' => 'required|integer|min:1|max:2147483647',
        ]);

        $id = DB::transaction(function () use ($datos, $request) {
            $id = DB::table('traslados')->insertGetId([
                'bodega_origen_id' => $datos['bodega_origen_id'],
                'bodega_destino_id' => $datos['bodega_destino_id'],
                'estado' => self::PENDIENTE,
                'motivo' => $datos['motivo'] ?? null,
                'creado_por' => $this->usuario($request),
            ]);

            DB::table('traslado_detalles')->insert(array_map(
                fn ($d) => ['traslado_id' => $id, 'producto_id' => strtolower($d['producto_id']), 'cantidad' => $d['cantidad']],
                $datos['detalles'],
            ));

            return $id;
        });

        return response()->json($this->traslado($id), 201);
    }

    /** Filtros: estado, bodega_id (origen o destino). */
    public function listar(Request $request): JsonResponse
    {
        $f = $request->validate([
            'estado' => 'nullable|in:' . implode(',', [self::PENDIENTE, self::EN_TRANSITO, self::CONFIRMADO, self::CANCELADO]),
            'bodega_id' => 'nullable|integer|min:1',
        ]);

        $ids = DB::table('traslados')
            ->when($f['estado'] ?? null, fn ($q, $v) => $q->where('estado', $v))
            ->when($f['bodega_id'] ?? null, fn ($q, $v) => $q->where(fn ($w) => $w->where('bodega_origen_id', $v)->orWhere('bodega_destino_id', $v)))
            ->orderByDesc('id')->limit(200)->pluck('id');

        return response()->json($ids->map(fn ($id) => $this->traslado($id))->values());
    }

    public function mostrar(int $traslado): JsonResponse
    {
        return response()->json($this->traslado($traslado));
    }

    /** Descarga el origen. PENDIENTE -> EN_TRANSITO. */
    public function ejecutar(Request $request, int $traslado): JsonResponse
    {
        $usuario = $this->usuario($request);

        $this->transicionar($traslado, [self::PENDIENTE], function ($t, $detalles) use ($usuario) {
            foreach ($detalles as $d) {
                $this->inventario->mover(
                    $t->bodega_origen_id, $d->producto_id, -$d->cantidad, InventarioService::TRASLADO_SALIDA,
                    'Traslado a bodega ' . $t->bodega_destino_id, 'traslado:' . $t->id, $usuario,
                );
            }

            return ['estado' => self::EN_TRANSITO, 'ejecutado_en' => now()];
        });

        return response()->json($this->traslado($traslado));
    }

    /** Ingresa la mercancia en el destino. EN_TRANSITO -> CONFIRMADO. */
    public function confirmar(Request $request, int $traslado): JsonResponse
    {
        $usuario = $this->usuario($request);

        $this->transicionar($traslado, [self::EN_TRANSITO], function ($t, $detalles) use ($usuario) {
            foreach ($detalles as $d) {
                $this->inventario->mover(
                    $t->bodega_destino_id, $d->producto_id, $d->cantidad, InventarioService::TRASLADO_ENTRADA,
                    'Traslado desde bodega ' . $t->bodega_origen_id, 'traslado:' . $t->id, $usuario,
                );
            }

            return ['estado' => self::CONFIRMADO, 'confirmado_en' => now()];
        });

        return response()->json($this->traslado($traslado));
    }

    /** Cancela un traslado PENDIENTE, o uno EN_TRANSITO devolviendo el stock al origen. */
    public function cancelar(Request $request, int $traslado): JsonResponse
    {
        $usuario = $this->usuario($request);

        $this->transicionar($traslado, [self::PENDIENTE, self::EN_TRANSITO], function ($t, $detalles) use ($usuario) {
            if ($t->estado === self::EN_TRANSITO) {
                foreach ($detalles as $d) {
                    $this->inventario->mover(
                        $t->bodega_origen_id, $d->producto_id, $d->cantidad, InventarioService::TRASLADO_REVERSO,
                        'Traslado cancelado', 'traslado:' . $t->id, $usuario,
                    );
                }
            }

            return ['estado' => self::CANCELADO, 'cancelado_en' => now()];
        });

        return response()->json($this->traslado($traslado));
    }

    /**
     * Ejecuta un cambio de estado en una transaccion. Bloquea primero la fila del traslado, asi dos peticiones
     * simultaneas (por ejemplo, dos "ejecutar") no pueden mover el stock dos veces. Las lineas se recorren
     * ordenadas por producto para que los bloqueos de stock sigan siempre el mismo orden.
     */
    private function transicionar(int $id, array $estadosPermitidos, callable $accion): void
    {
        DB::transaction(function () use ($id, $estadosPermitidos, $accion) {
            $t = DB::table('traslados')->where('id', $id)->lockForUpdate()->first();
            abort_unless($t, 404, 'Traslado no encontrado.');

            if (! in_array($t->estado, $estadosPermitidos, true)) {
                abort(409, "El traslado está en estado {$t->estado}; esta acción solo aplica a: " . implode(', ', $estadosPermitidos) . '.');
            }

            $detalles = DB::table('traslado_detalles')->where('traslado_id', $id)->orderBy('producto_id')->get();

            DB::table('traslados')->where('id', $id)->update($accion($t, $detalles));
        }, self::INTENTOS_POR_DEADLOCK);
    }

    private function traslado(int $id): array
    {
        $t = DB::table('traslados')->where('id', $id)->first();
        abort_unless($t, 404, 'Traslado no encontrado.');

        return [
            'id' => $t->id,
            'estado' => $t->estado,
            'bodega_origen_id' => $t->bodega_origen_id,
            'bodega_destino_id' => $t->bodega_destino_id,
            'motivo' => $t->motivo,
            'creado_por' => $t->creado_por,
            'created_at' => $t->created_at,
            'ejecutado_en' => $t->ejecutado_en,
            'confirmado_en' => $t->confirmado_en,
            'cancelado_en' => $t->cancelado_en,
            'detalles' => DB::table('traslado_detalles')->where('traslado_id', $id)->orderBy('producto_id')
                ->get(['producto_id', 'cantidad'])->map(fn ($d) => ['producto_id' => $d->producto_id, 'cantidad' => (int) $d->cantidad]),
        ];
    }
}
