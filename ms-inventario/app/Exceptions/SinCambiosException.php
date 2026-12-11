<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

class SinCambiosException extends RuntimeException
{
    public function __construct(public readonly int $saldo)
    {
        parent::__construct('Sin cambios.');
    }

    public function render(): JsonResponse
    {
        return response()->json([
            'error' => 'La cantidad real coincide con el saldo actual: no hay nada que ajustar.',
            'saldo' => $this->saldo,
        ], 422);
    }
}
