<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Validator;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'nombre_completo' => 'required|string|max:255',
            'email' => 'required|string|email|max:255|unique:users',
            'password' => 'required|string|min:8',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors(), 400);
        }

        $user = User::create([
            'nombre_completo' => $request->nombre_completo,
            'email' => $request->email,
            'password' => Hash::make($request->password),
            // El registro publico siempre crea operadores: los administradores los asigna otro administrador.
            'rol_id' => User::ROL_OPERADOR,
        ]);

        $token = auth('api')->login($user);

        return response()->json([
            'mensaje' => 'Usuario registrado exitosamente',
            'usuario' => $user,
            'token' => $token
        ], 201);
    }

    public function login(Request $request)
    {
        $credentials = $request->only('email', 'password') + ['activo' => true];

        if (!$token = auth('api')->attempt($credentials)) {
            return response()->json(['error' => 'Credenciales inválidas'], 401);
        }

        return response()->json([
            'access_token' => $token,
            'token_type' => 'bearer',
            'expires_in' => auth('api')->factory()->getTTL() * 60
        ]);
    }

    public function me()
    {
        return response()->json(auth('api')->user());
    }

    /**
     * Invalida el token actual en ms-usuarios (lista negra). Los demas servicios validan el JWT sin estado,
     * asi que lo siguen aceptando hasta que expire; el cliente debe descartarlo.
     */
    public function logout()
    {
        auth('api')->logout();

        return response()->json(['mensaje' => 'Sesión cerrada correctamente']);
    }

    public function cambiarPassword(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'password_actual' => 'required|string',
            'password' => 'required|string|min:8|confirmed|different:password_actual',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors(), 400);
        }

        $user = auth('api')->user();

        if (!Hash::check($request->password_actual, $user->password)) {
            return response()->json(['error' => 'La contraseña actual es incorrecta'], 400);
        }

        $user->password = $request->password;
        $user->save();

        // Obliga a iniciar sesion de nuevo con la contrasena nueva.
        auth('api')->logout();

        return response()->json(['mensaje' => 'Contraseña actualizada. Inicia sesión de nuevo.']);
    }

    /** Siempre responde igual para no revelar que correos tienen cuenta. */
    public function recuperarPassword(Request $request)
    {
        $validator = Validator::make($request->all(), ['email' => 'required|string|email']);

        if ($validator->fails()) {
            return response()->json($validator->errors(), 400);
        }

        Password::sendResetLink($request->only('email'));

        return response()->json(['mensaje' => 'Si el correo está registrado, recibirás instrucciones para restablecer la contraseña.']);
    }

    public function restablecerPassword(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'email' => 'required|string|email',
            'token' => 'required|string',
            'password' => 'required|string|min:8|confirmed',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors(), 400);
        }

        $status = Password::reset(
            $request->only('email', 'token', 'password', 'password_confirmation'),
            function (User $user, string $password) {
                $user->forceFill(['password' => $password])->save();
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            return response()->json(['error' => 'El enlace de recuperación es inválido o venció'], 400);
        }

        return response()->json(['mensaje' => 'Contraseña restablecida correctamente']);
    }
}
