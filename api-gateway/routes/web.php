<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json(['servicio' => 'sisinv-api-gateway', 'estado' => 'ok']);
});
