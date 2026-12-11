<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;

/** Crea el primer administrador (o promueve a uno existente), ya que el registro publico solo crea operadores. */
class CrearAdmin extends Command
{
    protected $signature = 'usuarios:crear-admin
        {email : Correo del administrador}
        {--nombre= : Nombre completo (obligatorio si el usuario no existe)}
        {--password= : Contraseña (se pide por consola si se omite)}';

    protected $description = 'Crea un usuario administrador o promueve a uno existente';

    public function handle(): int
    {
        $email = $this->argument('email');
        $usuario = User::where('email', $email)->first();

        if ($usuario) {
            $usuario->update(['rol_id' => User::ROL_ADMIN, 'activo' => true]);
            $this->info("El usuario {$email} ahora es administrador.");

            return self::SUCCESS;
        }

        $nombre = $this->option('nombre');
        if (!$nombre) {
            $this->error('El usuario no existe: indica --nombre para crearlo.');

            return self::FAILURE;
        }

        $password = $this->option('password') ?: $this->secret('Contraseña');
        if (!$password || strlen($password) < 8) {
            $this->error('La contraseña debe tener al menos 8 caracteres.');

            return self::FAILURE;
        }

        User::create([
            'nombre_completo' => $nombre,
            'email' => $email,
            'password' => $password,
            'rol_id' => User::ROL_ADMIN,
        ]);
        $this->info("Administrador {$email} creado.");

        return self::SUCCESS;
    }
}
