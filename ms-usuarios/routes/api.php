<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;

Route::prefix('usuarios')->group(function () {
    Route::post('registro', [AuthController::class, 'register']);
    Route::post('login', [AuthController::class, 'login']);
    Route::post('recuperar-password', [AuthController::class, 'recuperarPassword'])->middleware('throttle:password-reset');
    Route::post('restablecer-password', [AuthController::class, 'restablecerPassword'])->middleware('throttle:password-reset');

    Route::middleware(['auth:api', 'rol'])->group(function () {
        Route::get('me', [AuthController::class, 'me']);
        Route::post('logout', [AuthController::class, 'logout']);
        Route::post('cambiar-password', [AuthController::class, 'cambiarPassword']);
    });
});
