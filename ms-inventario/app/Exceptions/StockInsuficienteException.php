<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

class StockInsuficienteException extends RuntimeException
{
    public function __construct(public readonly int $disponible, public readonly int $solicitado)
    {
        parent::__construct('Stock insuficiente.');
    }

    public function render(): JsonResponse
    {
        return response()->json([
            'error' => 'Stock insuficiente.',
            'disponible' => $this->disponible,
            'solicitado' => $this->solicitado,
        ], 409);
    }
}
