<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('traslados', function (Blueprint $table) {
            $table->id();
            $table->foreignId('bodega_origen_id')->constrained('bodegas');
            $table->foreignId('bodega_destino_id')->constrained('bodegas');
            $table->string('estado', 20)->index();
            $table->string('motivo')->nullable();
            $table->uuid('creado_por')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->timestamp('ejecutado_en')->nullable();
            $table->timestamp('confirmado_en')->nullable();
            $table->timestamp('cancelado_en')->nullable();
        });

        Schema::create('traslado_detalles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('traslado_id')->constrained('traslados')->cascadeOnDelete();
            $table->uuid('producto_id');
            $table->unsignedInteger('cantidad');
            $table->unique(['traslado_id', 'producto_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('traslado_detalles');
        Schema::dropIfExists('traslados');
    }
};
