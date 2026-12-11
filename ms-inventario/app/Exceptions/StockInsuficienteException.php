<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

class StockInsuficienteException extends RuntimeException
{
    public function __construct(public readonly int $disponible, public readonly int $solicitado, public readonly ?string $producto = null)
    {
        parent::__construct('Stock insuficiente.');
    }

    public function render(): JsonResponse
    {
        return response()->json(array_filter([
            'error' => 'Stock insuficiente.',
            'producto_id' => $this->producto,
            'disponible' => $this->disponible,
            'solicitado' => $this->solicitado,
        ], fn ($v) => $v !== null), 409);
    }
}
