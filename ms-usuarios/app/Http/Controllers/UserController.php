<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

/** Gestion de usuarios y roles (RF07). Solo accesible para administradores (middleware rol:1). */
class UserController extends Controller
{
    private const ROLES = [User::ROL_ADMIN, User::ROL_OPERADOR];

    /** Filtros: q (nombre o correo), rol_id, activo. */
    public function index(Request $request): JsonResponse
    {
        $consulta = User::query();

        if ($request->filled('q')) {
            $patron = '%' . $request->query('q') . '%';
            $consulta->where(fn ($q) => $q->where('nombre_completo', 'like', $patron)->orWhere('email', 'like', $patron));
        }
        if ($request->filled('rol_id')) {
            $consulta->where('rol_id', (int) $request->query('rol_id'));
        }
        if ($request->filled('activo')) {
            $consulta->where('activo', filter_var($request->query('activo'), FILTER_VALIDATE_BOOLEAN));
        }

        return response()->json($consulta->orderBy('nombre_completo')->get());
    }

    public function show(User $usuario): JsonResponse
    {
        return response()->json($usuario);
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'nombre_completo' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'password' => 'required|string|min:8',
            'rol_id' => ['required', 'integer', Rule::in(self::ROLES)],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors(), 400);
        }

        $usuario = User::create($validator->validated());

        return response()->json(['mensaje' => 'Usuario creado exitosamente', 'usuario' => $usuario], 201);
    }

    public function update(Request $request, User $usuario): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'nombre_completo' => 'sometimes|required|string|max:255',
            'email' => ['sometimes', 'required', 'string', 'email', 'max:255', Rule::unique('users')->ignore($usuario->id)],
            'password' => 'sometimes|required|string|min:8',
            'rol_id' => ['sometimes', 'required', 'integer', Rule::in(self::ROLES)],
            'activo' => 'sometimes|required|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors(), 400);
        }

        $datos = $validator->validated();

        // Evita que el unico administrador se deje sin acceso por accidente.
        if ($this->esElMismo($usuario) && (
            (isset($datos['rol_id']) && $datos['rol_id'] !== $usuario->rol_id)
            || (isset($datos['activo']) && !$datos['activo'])
        )) {
            return response()->json(['error' => 'No puedes cambiar tu propio rol ni desactivar tu cuenta'], 422);
        }

        $usuario->update($datos);

        return response()->json(['mensaje' => 'Usuario actualizado exitosamente', 'usuario' => $usuario->fresh()]);
    }

    /** Baja logica: el usuario se conserva, pero ya no puede iniciar sesion. */
    public function destroy(User $usuario): JsonResponse
    {
        if ($this->esElMismo($usuario)) {
            return response()->json(['error' => 'No puedes desactivar tu propia cuenta'], 422);
        }

        $usuario->update(['activo' => false]);

        return response()->json(['mensaje' => 'Usuario dado de baja']);
    }

    private function esElMismo(User $usuario): bool
    {
        return auth('api')->id() === $usuario->id;
    }
}
