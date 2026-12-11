import React, { useState } from 'react';
import { apiFetch, setToken } from '../api';

export default function AuthView({ onAuthenticated }) {
  const [mode, setMode] = useState('login'); // login | register | recover | reset
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [email, setEmail] = useState('crgonzalezvi@unal.edu.co');
  const [password, setPassword] = useState('password123');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [loading, setLoading] = useState(false);

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setOk('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    setLoading(true);
    try {
      if (mode === 'login' || mode === 'register') {
        const path = mode === 'login' ? '/api/usuarios/login' : '/api/usuarios/registro';
        const payload = mode === 'login'
          ? { email, password }
          : { nombre_completo: nombreCompleto, email, password };
        const data = await apiFetch(path, { method: 'POST', body: JSON.stringify(payload) });
        const jwt = data?.access_token || data?.token;
        if (!jwt) throw new Error('El servidor no devolvió un token JWT.');
        setToken(jwt);
        onAuthenticated(jwt);
      } else if (mode === 'recover') {
        const res = await apiFetch('/api/usuarios/recuperar-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setOk(res?.mensaje || 'Instrucciones enviadas si el correo existe.');
      } else if (mode === 'reset') {
        const res = await apiFetch('/api/usuarios/restablecer-password', {
          method: 'POST',
          body: JSON.stringify({
            email,
            token: resetToken,
            password,
            password_confirmation: passwordConfirm,
          }),
        });
        setOk(res?.mensaje || 'Contraseña restablecida correctamente.');
        setMode('login');
        setPassword('');
        setPasswordConfirm('');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const titles = {
    login: 'Inicia sesión en el sistema',
    register: 'Registro de Operador de Bodega (Rol 2)',
    recover: 'Recuperar acceso por correo electrónico',
    reset: 'Restablecer contraseña con token',
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={handleSubmit}>
        <h1>SisInv</h1>
        <p>{titles[mode]}</p>
        {error && <div className="alert alert-err">{error}</div>}
        {ok && <div className="alert alert-ok">{ok}</div>}

        {mode === 'register' && (
          <div className="field">
            <label>Nombre completo</label>
            <input value={nombreCompleto} onChange={(e) => setNombreCompleto(e.target.value)} required />
          </div>
        )}

        <div className="field">
          <label>Correo electrónico</label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>

        {mode === 'reset' && (
          <div className="field">
            <label>Token de recuperación</label>
            <input value={resetToken} onChange={(e) => setResetToken(e.target.value)} required />
          </div>
        )}

        {mode !== 'recover' && (
          <div className="field">
            <label>{mode === 'reset' ? 'Nueva contraseña (mín. 8 caracteres)' : 'Contraseña'}</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
        )}

        {mode === 'reset' && (
          <div className="field">
            <label>Confirmar nueva contraseña</label>
            <input type="password" value={passwordConfirm} onChange={(e) => setPasswordConfirm(e.target.value)} required />
          </div>
        )}

        <button className="btn" style={{ width: '100%' }} disabled={loading}>
          {loading ? 'Procesando...' : (
            mode === 'login' ? 'Iniciar sesión' :
            mode === 'register' ? 'Registrarme' :
            mode === 'recover' ? 'Enviar enlace de recuperación' :
            'Restablecer contraseña'
          )}
        </button>

        <div className="actions" style={{ marginTop: '0.85rem', justifyContent: 'space-between' }}>
          {mode !== 'login' && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => switchMode('login')}>
              Volver a Login
            </button>
          )}
          {mode === 'login' && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => switchMode('register')}>
              Crear cuenta
            </button>
          )}
          {mode !== 'recover' && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => switchMode('recover')}>
              ¿Olvidaste tu clave?
            </button>
          )}
          {mode === 'recover' && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => switchMode('reset')}>
              Ya tengo token
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
