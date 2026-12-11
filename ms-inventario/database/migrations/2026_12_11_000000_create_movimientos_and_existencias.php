<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Sustituye la tabla `entradas` (que solo permitia sumar) por:
 *  - `existencias`: saldo actual por bodega y producto, y su stock minimo. Es la fila que se bloquea
 *    para serializar los movimientos concurrentes y evitar saldos negativos.
 *  - `movimientos`: libro auditable de cada cambio (tipo, delta con signo, saldo posterior, quien y cuando).
 */
return new class extends Migration {
    public function up(): void
    {
        Schema::create('existencias', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bodega_id')->constrained('bodegas');
            $table->uuid('producto_id');
            $table->unsignedInteger('cantidad')->default(0);
            $table->unsignedInteger('stock_minimo')->default(0);
            $table->timestamps();
            $table->unique(['bodega_id', 'producto_id']);
        });

        Schema::create('movimientos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bodega_id')->constrained('bodegas');
            $table->uuid('producto_id');
            $table->string('tipo', 30);
            $table->integer('cantidad_delta');
            $table->unsignedInteger('saldo_posterior');
            $table->string('motivo')->nullable();
            $table->string('referencia', 80)->nullable();
            $table->uuid('usuario_id')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['bodega_id', 'producto_id', 'id']);
            $table->index('tipo');
            $table->index('created_at');
        });

        // Conserva el historial: cada entrada pasa a ser un movimiento ENTRADA con su mismo id y fecha.
        $saldos = [];
        DB::table('entradas')->orderBy('id')->chunkById(500, function ($entradas) use (&$saldos) {
            foreach ($entradas as $entrada) {
                $clave = $entrada->bodega_id . '|' . $entrada->producto_id;
                $saldos[$clave] = ($saldos[$clave] ?? 0) + (int) $entrada->cantidad;

                DB::table('movimientos')->insert([
                    'id' => $entrada->id,
                    'bodega_id' => $entrada->bodega_id,
                    'producto_id' => $entrada->producto_id,
                    'tipo' => 'ENTRADA',
                    'cantidad_delta' => (int) $entrada->cantidad,
                    'saldo_posterior' => $saldos[$clave],
                    'created_at' => $entrada->created_at,
                ]);
            }
        });

        foreach ($saldos as $clave => $cantidad) {
            [$bodega, $producto] = explode('|', $clave);
            DB::table('existencias')->insert([
                'bodega_id' => $bodega,
                'producto_id' => $producto,
                'cantidad' => $cantidad,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        Schema::drop('entradas');
    }

    public function down(): void
    {
        Schema::create('entradas', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bodega_id')->constrained('bodegas');
            $table->uuid('producto_id');
            $table->unsignedInteger('cantidad');
            $table->timestamp('created_at')->useCurrent();
            $table->index(['bodega_id', 'producto_id']);
        });

        // Solo las entradas positivas tienen equivalente en el modelo anterior.
        DB::table('movimientos')->where('tipo', 'ENTRADA')->orderBy('id')->each(function ($m) {
            DB::table('entradas')->insert([
                'id' => $m->id,
                'bodega_id' => $m->bodega_id,
                'producto_id' => $m->producto_id,
                'cantidad' => $m->cantidad_delta,
                'created_at' => $m->created_at,
            ]);
        });

        Schema::dropIfExists('movimientos');
        Schema::dropIfExists('existencias');
    }
};
