<?php

namespace App\Providers;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Detras del gateway todas las peticiones llegan desde su IP, asi que se limita por correo y no por IP.
        RateLimiter::for('password-reset', function (Request $request) {
            return Limit::perMinute(5)->by(strtolower((string) $request->input('email')));
        });

        // El enlace de recuperacion apunta al frontend, que enviara el token a /usuarios/restablecer-password.
        ResetPassword::createUrlUsing(function ($user, string $token) {
            $frontend = rtrim(env('FRONTEND_URL', 'http://localhost:3000'), '/');

            return $frontend . '/restablecer-password?token=' . $token . '&email=' . urlencode($user->getEmailForPasswordReset());
        });
    }
}
