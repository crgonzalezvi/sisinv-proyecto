<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Exige un usuario autenticado y activo y, si se indican, que tenga alguno de los roles dados.
 * Uso: `rol` (cualquier usuario activo) o `rol:1` (solo administradores).
 * El rol se lee de la base de datos, no del token, asi que un cambio de rol o una baja surten efecto de inmediato.
 */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = auth('api')->user();

        if (!$user || !$user->activo) {
            return response()->json(['error' => 'Usuario no autenticado o inactivo.'], 401);
        }

        if ($roles && !in_array((string) $user->rol_id, $roles, true)) {
            return response()->json(['error' => 'No tienes permisos para realizar esta acción.'], 403);
        }

        return $next($request);
    }
}
