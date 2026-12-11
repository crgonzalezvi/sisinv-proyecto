<?php

namespace App\Http\Controllers\Concerns;

use Illuminate\Http\Request;

trait IdentificaUsuario
{
    /** Usuario que origina la peticion: lo informa el gateway tras validar el JWT. */
    private function usuario(Request $request): ?string
    {
        $id = $request->header('X-Usuario-Id');

        return is_string($id) && preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $id) ? strtolower($id) : null;
    }
}
