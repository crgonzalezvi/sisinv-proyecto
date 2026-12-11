<?php

use App\Http\Controllers\InventarioController;
use Illuminate\Support\Facades\Route;

Route::prefix('inventario')->controller(InventarioController::class)->group(function () {
    Route::post('bodegas', 'crearBodega');
    Route::post('recepciones', 'recibirOrden');
    Route::post('entradas', 'registrarEntrada');
    Route::post('salidas', 'registrarSalida');
    Route::post('ajustes', 'registrarAjuste');
    Route::post('devoluciones', 'registrarDevolucion');
    Route::get('bodegas/{bodega}/productos/{producto}/stock', 'stock')
        ->whereNumber('bodega')->whereUuid('producto');
    Route::put('bodegas/{bodega}/productos/{producto}/stock-minimo', 'fijarStockMinimo')
        ->whereNumber('bodega')->whereUuid('producto');
    Route::get('alertas', 'alertas');
    Route::get('bodegas/{bodega}/productos/{producto}/kardex', 'kardex')
    ->whereNumber('bodega')->whereUuid('producto');
});
