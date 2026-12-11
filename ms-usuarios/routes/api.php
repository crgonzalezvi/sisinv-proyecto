<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\UserController;

Route::prefix('usuarios')->group(function () {
    Route::post('registro', [AuthController::class, 'register']);
    Route::post('login', [AuthController::class, 'login']);
    Route::post('recuperar-password', [AuthController::class, 'recuperarPassword'])->middleware('throttle:password-reset');
    Route::post('restablecer-password', [AuthController::class, 'restablecerPassword'])->middleware('throttle:password-reset');

    Route::middleware(['auth:api', 'rol'])->group(function () {
        Route::get('me', [AuthController::class, 'me']);
        Route::post('logout', [AuthController::class, 'logout']);
        Route::post('cambiar-password', [AuthController::class, 'cambiarPassword']);

        Route::middleware('rol:1')->controller(UserController::class)->group(function () {
            Route::get('/', 'index');
            Route::post('/', 'store');
            Route::get('{usuario}', 'show')->whereUuid('usuario');
            Route::match(['put', 'patch'], '{usuario}', 'update')->whereUuid('usuario');
            Route::delete('{usuario}', 'destroy')->whereUuid('usuario');
        });
    });
});
