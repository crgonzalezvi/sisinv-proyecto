import React, { useEffect, useState } from 'react';
import { apiFetch, extractList } from '../api';

const EMPTY_USR = { nombre_completo: '', email: '', password: '', rol_id: '2' };

export default function UsuariosView({ isAdmin, usuarioActual, onLogout, notifyOk, notifyErr }) {
  const [usuarios, setUsuarios] = useState([]);
  const [form, setForm] = useState(EMPTY_USR);
  const [editingId, setEditingId] = useState(null);
  const [pwdForm, setPwdForm] = useState({ password_actual: '', password: '', password_confirmation: '' });

  const cargarUsuarios = async () => {
    if (!isAdmin) return;
    try {
      const data = await apiFetch('/api/usuarios');
      setUsuarios(extractList(data));
    } catch (err) {
      notifyErr(err);
    }
  };

  useEffect(() => { cargarUsuarios(); }, [isAdmin]);

  const guardarUsuario = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        nombre_completo: form.nombre_completo.trim(),
        email: form.email.trim(),
        rol_id: Number(form.rol_id),
      };
      if (form.password.trim()) payload.password = form.password;

      if (editingId) {
        await apiFetch(`/api/usuarios/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        notifyOk('Usuario actualizado.');
      } else {
        await apiFetch('/api/usuarios', { method: 'POST', body: JSON.stringify(payload) });
        notifyOk('Usuario creado exitosamente.');
      }
      setForm(EMPTY_USR);
      setEditingId(null);
      await cargarUsuarios();
    } catch (err) {
      notifyErr(err);
    }
  };

  const toggleActivo = async (u) => {
    try {
      if (u.activo) {
        await apiFetch(`/api/usuarios/${u.id}`, { method: 'DELETE' });
        notifyOk(`Usuario ${u.email} dado de baja.`);
      } else {
        await apiFetch(`/api/usuarios/${u.id}`, { method: 'PATCH', body: JSON.stringify({ activo: true }) });
        notifyOk(`Usuario ${u.email} reactivado.`);
      }
      await cargarUsuarios();
    } catch (err) {
      notifyErr(err);
    }
  };

  const cambiarPassword = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/usuarios/cambiar-password', { method: 'POST', body: JSON.stringify(pwdForm) });
      notifyOk('Contraseña actualizada. Cerrando sesión...');
      setTimeout(onLogout, 1200);
    } catch (err) {
      notifyErr(err);
    }
  };

  return (
    <>
      {isAdmin && (
        <>
          <form className="card" onSubmit={guardarUsuario}>
            <h3>{editingId ? 'Editar Usuario' : 'Crear Nuevo Usuario (RF07)'}</h3>
            <div className="row">
              <div className="field"><label>Nombre completo</label><input value={form.nombre_completo} onChange={(e) => setForm({ ...form, nombre_completo: e.target.value })} required /></div>
              <div className="field"><label>Correo</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
              <div className="field">
                <label>{editingId ? 'Nueva contraseña (opcional)' : 'Contraseña (mín. 8)'}</label>
                <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!editingId} />
              </div>
              <div className="field" style={{ maxWidth: '190px' }}>
                <label>Rol</label>
                <select value={form.rol_id} onChange={(e) => setForm({ ...form, rol_id: e.target.value })}>
                  <option value="1">Administrador (Rol 1)</option>
                  <option value="2">Operador (Rol 2)</option>
                </select>
              </div>
              <div className="actions">
                <button className="btn" type="submit">{editingId ? 'Guardar' : 'Crear usuario'}</button>
                {editingId && (
                  <button type="button" className="btn btn-secondary" onClick={() => { setEditingId(null); setForm(EMPTY_USR); }}>
                    Cancelar
                  </button>
                )}
              </div>
            </div>
          </form>

          <div className="card">
            <h3>Usuarios del Sistema</h3>
            <table>
              <thead>
                <tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th>Acciones</th></tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.nombre_completo}</strong></td>
                    <td>{u.email}</td>
                    <td><span className={`badge ${Number(u.rol_id) === 1 ? '' : 'badge-muted'}`}>{Number(u.rol_id) === 1 ? 'Administrador' : 'Operador'}</span></td>
                    <td><span className={`badge ${u.activo ? 'badge-ok' : 'badge-err'}`}>{u.activo ? 'Activo' : 'Inactivo'}</span></td>
                    <td>
                      <div className="actions">
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditingId(u.id);
                            setForm({ nombre_completo: u.nombre_completo, email: u.email, password: '', rol_id: String(u.rol_id) });
                          }}
                        >
                          Editar
                        </button>
                        {usuarioActual?.id !== u.id && (
                          <button className={`btn btn-sm ${u.activo ? 'btn-danger' : 'btn-success'}`} onClick={() => toggleActivo(u)}>
                            {u.activo ? 'Desactivar' : 'Activar'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <form className="card" onSubmit={cambiarPassword}>
        <h3>Cambiar mi Contraseña ({usuarioActual?.email})</h3>
        <div className="row">
          <div className="field"><label>Contraseña actual</label><input type="password" value={pwdForm.password_actual} onChange={(e) => setPwdForm({ ...pwdForm, password_actual: e.target.value })} required /></div>
          <div className="field"><label>Nueva contraseña (mín. 8)</label><input type="password" value={pwdForm.password} onChange={(e) => setPwdForm({ ...pwdForm, password: e.target.value })} required /></div>
          <div className="field"><label>Confirmar contraseña</label><input type="password" value={pwdForm.password_confirmation} onChange={(e) => setPwdForm({ ...pwdForm, password_confirmation: e.target.value })} required /></div>
          <button className="btn" type="submit">Actualizar contraseña</button>
        </div>
      </form>
    </>
  );
}
