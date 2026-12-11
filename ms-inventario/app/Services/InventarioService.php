<?php

namespace App\Services;

use App\Exceptions\SinCambiosException;
use App\Exceptions\StockInsuficienteException;
use Illuminate\Support\Facades\DB;

/**
 * Unico punto por el que cambia el stock. Cada movimiento actualiza el saldo en `existencias`
 * y deja su rastro en `movimientos` dentro de la misma transaccion.
 *
 * La fila de `existencias` se bloquea (SELECT ... FOR UPDATE) antes de leer el saldo, de modo que dos
 * movimientos simultaneos sobre el mismo producto y bodega se ejecutan uno tras otro y el saldo nunca
 * queda negativo.
 */
class InventarioService
{
    public const ENTRADA = 'ENTRADA';
    public const SALIDA = 'SALIDA';
    public const AJUSTE = 'AJUSTE';
    public const DEVOLUCION_CLIENTE = 'DEVOLUCION_CLIENTE';
    public const DEVOLUCION_PROVEEDOR = 'DEVOLUCION_PROVEEDOR';
    public const TRASLADO_SALIDA = 'TRASLADO_SALIDA';
    public const TRASLADO_ENTRADA = 'TRASLADO_ENTRADA';
    public const TRASLADO_REVERSO = 'TRASLADO_REVERSO';

    public const TIPOS = [
        self::ENTRADA, self::SALIDA, self::AJUSTE, self::DEVOLUCION_CLIENTE, self::DEVOLUCION_PROVEEDOR,
        self::TRASLADO_SALIDA, self::TRASLADO_ENTRADA, self::TRASLADO_REVERSO,
    ];

    private const INTENTOS_POR_DEADLOCK = 3;

    /**
     * Aplica `$delta` (positivo suma, negativo resta) al producto en la bodega.
     *
     * @return array{movimiento_id:int, saldo:int, stock_minimo:int, alerta:bool}
     * @throws StockInsuficienteException si el saldo quedaria negativo
     */
    public function mover(
        int $bodega,
        string $producto,
        int $delta,
        string $tipo,
        ?string $motivo = null,
        ?string $referencia = null,
        ?string $usuario = null,
    ): array {
        if ($delta === 0) {
            throw new \InvalidArgumentException('Un movimiento no puede tener cantidad cero.');
        }

        return DB::transaction(function () use ($bodega, $producto, $delta, $tipo, $motivo, $referencia, $usuario) {
            $filtro = ['bodega_id' => $bodega, 'producto_id' => $producto];

            // Solo una entrada puede crear la fila: una salida de un producto sin existencias no debe dejar basura.
            if ($delta > 0) {
                $this->crearExistencia($filtro);
            }

            $existencia = DB::table('existencias')->where($filtro)->lockForUpdate()->first();

            return $this->aplicar($filtro, $existencia, $delta, $tipo, $motivo, $referencia, $usuario);
        }, self::INTENTOS_POR_DEADLOCK);
    }

    /**
     * Deja el saldo en `$cantidadReal` (conteo fisico) registrando la diferencia como un AJUSTE.
     * El delta se calcula con la fila bloqueada, para que no dependa de una lectura anterior.
     *
     * @throws SinCambiosException si el saldo ya coincide
     */
    public function ajustarA(
        int $bodega,
        string $producto,
        int $cantidadReal,
        string $motivo,
        ?string $usuario = null,
    ): array {
        return DB::transaction(function () use ($bodega, $producto, $cantidadReal, $motivo, $usuario) {
            $filtro = ['bodega_id' => $bodega, 'producto_id' => $producto];

            if ($cantidadReal > 0) {
                $this->crearExistencia($filtro);
            }

            $existencia = DB::table('existencias')->where($filtro)->lockForUpdate()->first();
            $delta = $cantidadReal - (int) ($existencia->cantidad ?? 0);

            if ($delta === 0) {
                throw new SinCambiosException($cantidadReal);
            }

            return $this->aplicar($filtro, $existencia, $delta, self::AJUSTE, $motivo, null, $usuario);
        }, self::INTENTOS_POR_DEADLOCK);
    }

    private function crearExistencia(array $filtro): void
    {
        DB::table('existencias')->insertOrIgnore($filtro + ['cantidad' => 0, 'created_at' => now(), 'updated_at' => now()]);
    }

    /** Aplica el delta sobre una fila ya bloqueada. Debe llamarse dentro de una transaccion. */
    private function aplicar(array $filtro, ?object $existencia, int $delta, string $tipo, ?string $motivo, ?string $referencia, ?string $usuario): array
    {
        $disponible = (int) ($existencia->cantidad ?? 0);
        $saldo = $disponible + $delta;

        if ($saldo < 0) {
            throw new StockInsuficienteException($disponible, -$delta, $filtro['producto_id']);
        }

        DB::table('existencias')->where($filtro)->update(['cantidad' => $saldo, 'updated_at' => now()]);

        $movimiento = DB::table('movimientos')->insertGetId($filtro + [
            'tipo' => $tipo,
            'cantidad_delta' => $delta,
            'saldo_posterior' => $saldo,
            'motivo' => $motivo,
            'referencia' => $referencia,
            'usuario_id' => $usuario,
        ]);

        $minimo = (int) $existencia->stock_minimo;

        return [
            'movimiento_id' => $movimiento,
            'saldo' => $saldo,
            'stock_minimo' => $minimo,
            'alerta' => $saldo < $minimo,
        ];
    }
}
