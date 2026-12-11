<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\GatewayController;
use App\Http\Middleware\JwtAuthMiddleware;
use App\Http\Middleware\RolePolicyMiddleware;

Route::any('/{service}/{path?}', [GatewayController::class, 'handle'])
    ->where('path', '.*')
    ->middleware([JwtAuthMiddleware::class, RolePolicyMiddleware::class]);