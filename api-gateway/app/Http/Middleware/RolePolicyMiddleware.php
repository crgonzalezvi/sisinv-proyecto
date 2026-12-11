<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Autoriza cada peticion segun el rol del JWT (claim `rol_id`). Se ejecuta despues de JwtAuthMiddleware.
 *
 * - Administrador (1): acceso total.
 * - Operador de bodega (2): consulta todo el catalogo/inventario y registra movimientos de bodega.
 *   Cualquier otra escritura, y la administracion de usuarios, es solo del administrador.
 */
class RolePolicyMiddleware
{
    private const ROL_ADMIN = 1;
    private const ROL_OPERADOR = 2;

    /** Peticiones "METODO servicio/ruta" (admite *) que un operador puede hacer ademas de las de lectura. */
    private const OPERADOR_ESCRITURA = [
        'POST inventario/entradas',
        'POST inventario/salidas',
        'POST inventario/devoluciones',
        'POST inventario/traslados',
        'POST inventario/traslados/*',
        'POST ordenes/*/recepciones',
    ];

    /** Rutas de usuarios que cualquier usuario autenticado puede usar sobre su propia cuenta. */
    private const USUARIOS_PROPIAS = [
        'GET usuarios/me',
        'POST usuarios/logout',
        'POST usuarios/cambiar-password',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $claims = $request->attributes->get('jwt');
        if ($claims === null) {
            // Ruta publica (JwtAuthMiddleware no establecio claims): no hay rol que evaluar.
            return $next($request);
        }

        $rol = (int) ($claims['rol_id'] ?? 0);
        if ($rol === self::ROL_ADMIN) {
            return $next($request);
        }

        $path = trim(preg_replace('#^api/#', '', $request->path()), '/');
        $servicio = explode('/', $path)[0];
        $peticion = $request->method() . ' ' . $path;

        if ($rol === self::ROL_OPERADOR && $this->permitidaAlOperador($servicio, $request->method(), $peticion)) {
            return $next($request);
        }

        return response()->json(['error' => 'No tienes permisos para realizar esta acción.'], 403);
    }

    private function permitidaAlOperador(string $servicio, string $metodo, string $peticion): bool
    {
        if ($servicio === 'usuarios') {
            return $this->coincide($peticion, self::USUARIOS_PROPIAS);
        }

        if (in_array($metodo, ['GET', 'HEAD', 'OPTIONS'], true)) {
            return true;
        }

        return $this->coincide($peticion, self::OPERADOR_ESCRITURA);
    }

    private function coincide(string $peticion, array $patrones): bool
    {
        foreach ($patrones as $patron) {
            if (fnmatch($patron, $peticion)) {
                return true;
            }
        }

        return false;
    }
}
