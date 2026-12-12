<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class RequestLoggingMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $inicio = microtime(true);
        $requestId = $request->header('X-Request-Id') ?: (string) Str::uuid();
        $request->headers->set('X-Request-Id', $requestId);

        $response = $next($request);
        $response->headers->set('X-Request-Id', $requestId);

        $duracionMs = round((microtime(true) - $inicio) * 1000, 2);
        $claims = $request->attributes->get('jwt');
        // Solo el usuario del JWT validado: la cabecera X-Usuario-Id la controla el cliente.
        $userId = $claims['sub'] ?? null;

        $entrada = json_encode([
            'timestamp' => gmdate('c'),
            'service' => 'api-gateway',
            'level' => $response->getStatusCode() >= 500 ? 'ERROR' : ($response->getStatusCode() >= 400 ? 'WARN' : 'INFO'),
            'request_id' => $requestId,
            'method' => $request->method(),
            'path' => '/' . ltrim($request->path(), '/'),
            'status' => $response->getStatusCode(),
            'duration_ms' => $duracionMs,
            'user_id' => $userId,
            'ip' => $request->ip(),
        ], JSON_UNESCAPED_SLASHES);

        @file_put_contents('php://stderr', $entrada . PHP_EOL);

        return $response;
    }
}
