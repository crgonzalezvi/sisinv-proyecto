<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\GatewayController;
use App\Http\Middleware\JwtAuthMiddleware;
use App\Http\Middleware\RolePolicyMiddleware;

Route::get('/health', [GatewayController::class, 'health']);

Route::any('/{service}/{path?}', [GatewayController::class, 'handle'])
    ->where('path', '.*')
    ->middleware([JwtAuthMiddleware::class, RolePolicyMiddleware::class]);
