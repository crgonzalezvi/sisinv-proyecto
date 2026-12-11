<?php

use App\Http\Controllers\InventarioController;
use App\Http\Controllers\ReporteController;
use App\Http\Controllers\TrasladoController;
use Illuminate\Support\Facades\Route;

Route::prefix('inventario')->controller(InventarioController::class)->group(function () {
    Route::get('bodegas', 'listarBodegas');
    Route::post('bodegas', 'crearBodega');
    Route::get('bodegas/{bodega}', 'mostrarBodega')->whereNumber('bodega');
    Route::patch('bodegas/{bodega}', 'renombrarBodega')->whereNumber('bodega');
    Route::delete('bodegas/{bodega}', 'eliminarBodega')->whereNumber('bodega');
    Route::get('bodegas/{bodega}/stock', 'stockDeBodega')->whereNumber('bodega');
    Route::get('productos/{producto}/stock', 'stockPorProducto')->whereUuid('producto');
    Route::get('movimientos', 'movimientos');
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

    Route::controller(ReporteController::class)->prefix('reportes')->group(function () {
        Route::get('existencias', 'existencias');
        Route::get('valorizacion', 'valorizacion');
        Route::get('rotacion', 'rotacion');
    });

    Route::controller(TrasladoController::class)->prefix('traslados')->whereNumber('traslado')->group(function () {
        Route::get('/', 'listar');
        Route::post('/', 'planificar');
        Route::get('{traslado}', 'mostrar');
        Route::post('{traslado}/ejecutar', 'ejecutar');
        Route::post('{traslado}/confirmar', 'confirmar');
        Route::post('{traslado}/cancelar', 'cancelar');
    });
});
