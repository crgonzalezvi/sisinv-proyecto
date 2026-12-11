<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Valida el JWT (HS256) emitido por ms-usuarios antes de reenviar la peticion.
 * Si es valido, deja sus claims en $request->attributes->get('jwt').
 */
class JwtAuthMiddleware
{
    /** Rutas que no exigen token, como "METODO ruta" exacta (sin el prefijo /api). */
    private const PUBLIC_ROUTES = [
        'POST usuarios/login',
        'POST usuarios/registro',
        'POST usuarios/recuperar-password',
        'POST usuarios/restablecer-password',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $route = $request->method() . ' ' . trim(preg_replace('#^api/#', '', $request->path()), '/');
        if (in_array($route, self::PUBLIC_ROUTES, true)) {
            return $next($request);
        }

        $secret = env('JWT_SECRET');
        if (!$secret) {
            return response()->json(['error' => 'El gateway no tiene configurado JWT_SECRET.'], 503);
        }

        $token = $request->bearerToken();
        if (!$token) {
            return response()->json(['error' => 'Acceso denegado. Se requiere un Token JWT válido.'], 401);
        }

        $claims = $this->decode($token, $secret);
        if ($claims === null) {
            return response()->json(['error' => 'Token inválido o vencido.'], 401);
        }

        $request->attributes->set('jwt', $claims);

        return $next($request);
    }

    /** Devuelve los claims si la firma, la expiracion y el sujeto son validos; null en otro caso. */
    private function decode(string $token, string $secret): ?array
    {
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return null;
        }
        [$header64, $payload64, $signature64] = $parts;

        $header = json_decode($this->base64UrlDecode($header64) ?? '', true);
        $payload = json_decode($this->base64UrlDecode($payload64) ?? '', true);
        $signature = $this->base64UrlDecode($signature64);
        if (!is_array($header) || !is_array($payload) || $signature === null) {
            return null;
        }

        // Solo HS256: rechaza "none" y cualquier otro algoritmo.
        if (($header['alg'] ?? null) !== 'HS256') {
            return null;
        }

        $expected = hash_hmac('sha256', "$header64.$payload64", $secret, true);
        if (!hash_equals($expected, $signature)) {
            return null;
        }

        $now = time();
        if (!isset($payload['exp']) || !is_numeric($payload['exp']) || $payload['exp'] <= $now) {
            return null;
        }
        if (isset($payload['nbf']) && (!is_numeric($payload['nbf']) || $payload['nbf'] > $now)) {
            return null;
        }
        if (empty($payload['sub'])) {
            return null;
        }

        return $payload;
    }

    private function base64UrlDecode(string $data): ?string
    {
        $decoded = base64_decode(strtr($data, '-_', '+/'), true);

        return $decoded === false ? null : $decoded;
    }
}
