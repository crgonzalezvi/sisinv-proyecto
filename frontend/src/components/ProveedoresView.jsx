import React, { useState } from 'react';
import { apiFetch, extractList } from '../api';

const EMPTY_PROV = {
  identificacion_tributaria: '', razon_social: '', contacto: '', correo: '', telefono: '', direccion: '',
};

export default function ProveedoresView({ isAdmin, proveedores, productos, onReload, notifyOk, notifyErr }) {
  const [form, setForm] = useState(EMPTY_PROV);
  const [editingId, setEditingId] = useState(null);
  const [selectedProv, setSelectedProv] = useState(null);
  const [asociados, setAsociados] = useState([]);
  const [prodAsociarId, setProdAsociarId] = useState('');

  const prodMap = Object.fromEntries(productos.map((p) => [p.id, p]));

  const guardarProveedor = async (e) => {
    e.preventDefault();
    try {
      // ms-proveedores rechaza campos enviados con cadena vacía
      const payload = {};
      for (const [k, v] of Object.entries(form)) {
        if (String(v || '').trim()) payload[k] = String(v).trim();
      }
      if (editingId) {
        await apiFetch(`/api/proveedores/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        notifyOk('Proveedor actualizado correctamente.');
      } else {
        await apiFetch('/api/proveedores', { method: 'POST', body: JSON.stringify(payload) });
        notifyOk('Proveedor creado correctamente.');
      }
      setForm(EMPTY_PROV);
      setEditingId(null);
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const darDeBaja = async (pv) => {
    try {
      await apiFetch(`/api/proveedores/${pv.id}`, { method: 'DELETE' });
      if (selectedProv?.id === pv.id) setSelectedProv(null);
      notifyOk(`Proveedor "${pv.razon_social}" dado de baja.`);
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const cargarAsociados = async (pv) => {
    try {
      setSelectedProv(pv);
      const data = await apiFetch(`/api/proveedores/${pv.id}/productos`);
      setAsociados(extractList(data));
    } catch (err) {
      notifyErr(err);
    }
  };

  const asociarProducto = async (e) => {
    e.preventDefault();
    if (!selectedProv || !prodAsociarId) return;
    try {
      await apiFetch(`/api/proveedores/${selectedProv.id}/productos`, {
        method: 'POST',
        body: JSON.stringify({ producto_id: prodAsociarId }),
      });
      notifyOk('Producto asociado al proveedor.');
      setProdAsociarId('');
      await cargarAsociados(selectedProv);
    } catch (err) {
      notifyErr(err);
    }
  };

  const desasociarProducto = async (productoId) => {
    try {
      await apiFetch(`/api/proveedores/${selectedProv.id}/productos/${productoId}`, { method: 'DELETE' });
      notifyOk('Asociación eliminada.');
      await cargarAsociados(selectedProv);
    } catch (err) {
      notifyErr(err);
    }
  };

  return (
    <>
      {isAdmin && (
        <form className="card" onSubmit={guardarProveedor}>
          <h3>{editingId ? 'Editar Proveedor' : 'Nuevo Proveedor'}</h3>
          <div className="row" style={{ marginBottom: '0.8rem' }}>
            <div className="field"><label>NIT / ID Tributaria</label><input value={form.identificacion_tributaria} onChange={(e) => setForm({ ...form, identificacion_tributaria: e.target.value })} required /></div>
            <div className="field"><label>Razón Social</label><input value={form.razon_social} onChange={(e) => setForm({ ...form, razon_social: e.target.value })} required /></div>
            <div className="field"><label>Contacto</label><input value={form.contacto} onChange={(e) => setForm({ ...form, contacto: e.target.value })} /></div>
          </div>
          <div className="row">
            <div className="field"><label>Correo</label><input type="email" value={form.correo} onChange={(e) => setForm({ ...form, correo: e.target.value })} /></div>
            <div className="field"><label>Teléfono</label><input value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} /></div>
            <div className="field"><label>Dirección</label><input value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} /></div>
            <div className="actions">
              <button className="btn" type="submit">{editingId ? 'Guardar cambios' : 'Crear proveedor'}</button>
              {editingId && (
                <button type="button" className="btn btn-secondary" onClick={() => { setEditingId(null); setForm(EMPTY_PROV); }}>
                  Cancelar
                </button>
              )}
            </div>
          </div>
        </form>
      )}

      <div className="card">
        <h3>Directorio de Proveedores Activos</h3>
        {!proveedores.length ? <div className="empty">Sin proveedores activos</div> : (
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr><th>NIT</th><th>Razón Social</th><th>Contacto</th><th>Correo</th><th>Teléfono</th><th>Acciones</th></tr>
              </thead>
              <tbody>
                {proveedores.map((pv) => (
                  <tr key={pv.id}>
                    <td>{pv.identificacion_tributaria}</td>
                    <td><strong>{pv.razon_social}</strong></td>
                    <td>{pv.contacto || '—'}</td>
                    <td>{pv.correo || '—'}</td>
                    <td>{pv.telefono || '—'}</td>
                    <td>
                      <div className="actions">
                        <button className="btn btn-secondary btn-sm" onClick={() => cargarAsociados(pv)}>Productos</button>
                        {isAdmin && (
                          <>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEditingId(pv.id);
                                setForm({
                                  identificacion_tributaria: pv.identificacion_tributaria || '',
                                  razon_social: pv.razon_social || '',
                                  contacto: pv.contacto || '',
                                  correo: pv.correo || '',
                                  telefono: pv.telefono || '',
                                  direccion: pv.direccion || '',
                                });
                              }}
                            >
                              Editar
                            </button>
                            <button className="btn btn-danger btn-sm" onClick={() => darDeBaja(pv)}>Dar de baja</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedProv && (
        <div className="card">
          <h3>Productos asociados a {selectedProv.razon_social}</h3>
          {isAdmin && (
            <form className="row" style={{ marginBottom: '1rem' }} onSubmit={asociarProducto}>
              <div className="field">
                <label>Asociar producto del catálogo</label>
                <select value={prodAsociarId} onChange={(e) => setProdAsociarId(e.target.value)} required>
                  <option value="">Selecciona un producto...</option>
                  {productos.filter((p) => p.activo !== false).map((p) => (
                    <option key={p.id} value={p.id}>{p.sku} — {p.nombre}</option>
                  ))}
                </select>
              </div>
              <button className="btn" type="submit">Asociar producto</button>
            </form>
          )}
          {!asociados.length ? <div className="empty">Este proveedor aún no tiene productos asociados.</div> : (
            <table>
              <thead>
                <tr><th>SKU</th><th>Producto</th><th>Asociado desde</th>{isAdmin && <th>Acción</th>}</tr>
              </thead>
              <tbody>
                {asociados.map((a) => {
                  const p = prodMap[a.producto_id];
                  return (
                    <tr key={a.producto_id}>
                      <td>{p?.sku || a.producto_id.slice(0, 8)}</td>
                      <td>{p?.nombre || a.producto_id}</td>
                      <td>{a.creado_en?.slice(0, 19).replace('T', ' ') || '—'}</td>
                      {isAdmin && (
                        <td>
                          <button className="btn btn-danger btn-sm" onClick={() => desasociarProducto(a.producto_id)}>
                            Quitar
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </>
  );
}
