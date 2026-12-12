<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Una orden de compra puede recibirse en varias entregas parciales. La clave de idempotencia deja de ser la
 * orden y pasa a ser la recepcion (`recepcion_id`); las recepciones ya registradas conservan el id de su orden.
 */
return new class extends Migration {
    public function up(): void
    {
        Schema::table('recepciones', function (Blueprint $table) {
            $table->uuid('recepcion_id')->nullable()->after('orden_id');
        });
        DB::table('recepciones')->update(['recepcion_id' => DB::raw('orden_id')]);

        Schema::table('recepciones', function (Blueprint $table) {
            $table->dropPrimary();
        });
        Schema::table('recepciones', function (Blueprint $table) {
            $table->uuid('recepcion_id')->nullable(false)->change();
            $table->primary('recepcion_id');
            $table->index('orden_id');
        });
    }

    public function down(): void
    {
        // Solo es reversible mientras cada orden tenga una unica recepcion.
        Schema::table('recepciones', function (Blueprint $table) {
            $table->dropIndex(['orden_id']);
            $table->dropPrimary();
        });
        Schema::table('recepciones', function (Blueprint $table) {
            $table->primary('orden_id');
            $table->dropColumn('recepcion_id');
        });
    }
};
