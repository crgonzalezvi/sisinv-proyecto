<?php

namespace App\Http\Controllers;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class GatewayController extends Controller
{
    public function health()
    {
        $servicios = ['usuarios', 'productos', 'proveedores', 'inventario', 'ordenes'];
        $estado = [];

        foreach ($servicios as $srv) {
            $openUntil = Cache::store('file')->get("cb:{$srv}:open_until");
            $abierto = $openUntil && now()->timestamp < $openUntil;
            $estado[$srv] = [
                'circuit_breaker' => $abierto ? 'OPEN' : 'CLOSED',
                'fallos_consecutivos' => (int) Cache::store('file')->get("cb:{$srv}:failures", 0),
                'reapertura_en_segundos' => $abierto ? max(0, $openUntil - now()->timestamp) : 0,
            ];
        }

        return response()->json([
            'status' => 'UP',
            'gateway' => 'api-gateway',
            'resiliencia' => [
                'timeout_segundos' => (int) env('GATEWAY_TIMEOUT', 5),
                'connect_timeout_segundos' => (int) env('GATEWAY_CONNECT_TIMEOUT', 2),
                'reintentos_idempotentes' => (int) env('GATEWAY_RETRIES', 2),
                'umbral_circuit_breaker' => (int) env('GATEWAY_CB_THRESHOLD', 5),
                'cooldown_segundos' => (int) env('GATEWAY_CB_COOLDOWN', 15),
            ],
            'servicios' => $estado,
        ]);
    }

    public function handle(Request $request, $service, $path = null)
    {
        $services = [
            'usuarios'    => env('MS_USUARIOS_URL'),
            'productos'   => env('MS_PRODUCTOS_URL'),
            'proveedores' => env('MS_PROVEEDORES_URL'),
            'inventario'  => env('MS_INVENTARIO_URL'),
            'ordenes'     => env('MS_ORDENES_URL'),
            'reportes'    => env('MS_INVENTARIO_URL'),
        ];

        if (! array_key_exists($service, $services)) {
            return response()->json(['error' => 'Servicio o dominio no encontrado en el API Gateway'], 404);
        }

        // Alias /api/reportes/* -> /api/inventario/reportes/* en ms-inventario
        $targetService = $service;
        $targetPath = $path;
        if ($service === 'reportes') {
            $targetService = 'inventario';
            $targetPath = $path ? "reportes/{$path}" : 'reportes';
        }

        // 1. Circuit Breaker (RNF17): fail-fast si el microservicio superó el umbral de fallos
        $cbKeyFailures = "cb:{$targetService}:failures";
        $cbKeyOpenUntil = "cb:{$targetService}:open_until";
        $threshold = (int) env('GATEWAY_CB_THRESHOLD', 5);
        $cooldown = (int) env('GATEWAY_CB_COOLDOWN', 15);

        $openUntil = Cache::store('file')->get($cbKeyOpenUntil);
        if ($openUntil && now()->timestamp < $openUntil) {
            return response()->json([
                'error' => "Circuit Breaker abierto para {$targetService}. Servicio temporalmente aislado.",
                'circuit_breaker' => 'OPEN',
                'reintentar_en_segundos' => max(1, $openUntil - now()->timestamp),
            ], 503)->header('X-Circuit-Breaker', 'OPEN');
        }

        $baseUrl = rtrim($services[$service], '/');
        $url = $targetPath
            ? "{$baseUrl}/api/{$targetService}/{$targetPath}"
            : "{$baseUrl}/api/{$targetService}";

        $requestId = $request->header('X-Request-Id') ?: (string) Str::uuid();
        $timeout = (int) env('GATEWAY_TIMEOUT', 5);
        $connectTimeout = (int) env('GATEWAY_CONNECT_TIMEOUT', 2);
        $retries = in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true)
            ? (int) env('GATEWAY_RETRIES', 2)
            : 0;

        try {
            $headers = [
                'Accept'       => 'application/json',
                'Content-Type' => $request->header('Content-Type', 'application/json'),
                'X-Request-Id' => $requestId,
            ];

            if ($request->hasHeader('Authorization')) {
                $headers['Authorization'] = $request->header('Authorization');
            }

            if ($claims = $request->attributes->get('jwt')) {
                $headers['X-Usuario-Id'] = (string) $claims['sub'];
                $headers['X-Usuario-Rol'] = (string) ($claims['rol_id'] ?? '');
            }

            // 2. Timeout + Reintentos para operaciones idempotentes (RNF17)
            $client = Http::withHeaders($headers)
                ->connectTimeout($connectTimeout)
                ->timeout($timeout);

            if ($retries > 0) {
                $client = $client->retry($retries, 150, function ($exception) {
                    return $exception instanceof ConnectionException
                        || ($exception instanceof RequestException && in_array($exception->response?->status(), [502, 503, 504], true));
                }, throw: false);
            }

            $response = $client->send($request->method(), $url, [
                'query' => $request->query(),
                'body'  => $request->getContent(),
            ]);

            // Los servicios responden 503 cuando funcionan pero una dependencia suya (por ejemplo ms-productos)
            // no responde. Eso no indica que este servicio este caido, asi que no cuenta como fallo ni lo
            // reinicia: aislarlo bloquearia tambien las operaciones que no usan esa dependencia.
            if ($response->status() === 503) {
                // neutral
            } elseif ($response->status() >= 500) {
                $this->registrarFalloCircuitBreaker($targetService, $cbKeyFailures, $cbKeyOpenUntil, $threshold, $cooldown, $requestId);
            } else {
                Cache::store('file')->forget($cbKeyFailures);
                Cache::store('file')->forget($cbKeyOpenUntil);
            }

            return response($response->body(), $response->status())
                ->header('Content-Type', $response->header('Content-Type', 'application/json'))
                ->header('X-Request-Id', $requestId)
                ->header('X-Circuit-Breaker', 'CLOSED');

        } catch (\Throwable $e) {
            $this->registrarFalloCircuitBreaker($targetService, $cbKeyFailures, $cbKeyOpenUntil, $threshold, $cooldown, $requestId);

            return response()->json([
                'error'   => 'El microservicio destino no responde o excedió el timeout.',
                'servicio' => $targetService,
                'request_id' => $requestId,
                'detalle' => $e->getMessage(),
            ], 503)
                ->header('X-Request-Id', $requestId)
                ->header('X-Circuit-Breaker', Cache::store('file')->has($cbKeyOpenUntil) ? 'OPEN' : 'CLOSED');
        }
    }

    private function registrarFalloCircuitBreaker(string $service, string $keyFailures, string $keyOpenUntil, int $threshold, int $cooldown, string $requestId): void
    {
        $fallos = (int) Cache::store('file')->get($keyFailures, 0) + 1;
        Cache::store('file')->put($keyFailures, $fallos, 60);

        if ($fallos >= $threshold) {
            Cache::store('file')->put($keyOpenUntil, now()->timestamp + $cooldown, $cooldown);
            Log::warning("Circuit breaker OPEN para {$service}", [
                'service' => 'api-gateway',
                'target' => $service,
                'failures' => $fallos,
                'request_id' => $requestId,
            ]);
        }
    }
}
