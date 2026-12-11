import React, { useState } from 'react';
import { apiFetch, formatMoney } from '../api';

const EMPTY_PROD = {
  sku: '', nombre: '', descripcion: '', precio: '', unidad_medida: 'unidad', categoria_id: '', proveedor_id: '',
};
const EMPTY_CAT = { nombre: '', descripcion: '', parent_id: '' };

export default function CatalogoView({
  isAdmin, productos, categorias, proveedores, onReload, onOpenKardex, notifyOk, notifyErr,
}) {
  const [subtab, setSubtab] = useState('productos');
  const [prodForm, setProdForm] = useState(EMPTY_PROD);
  const [editingProdId, setEditingProdId] = useState(null);
  const [filtro, setFiltro] = useState('');

  const [catForm, setCatForm] = useState(EMPTY_CAT);
  const [editingCatId, setEditingCatId] = useState(null);

  const catMap = Object.fromEntries(categorias.map((c) => [c.id, c.nombre]));
  const provMap = Object.fromEntries(proveedores.map((p) => [p.id, p.razon_social]));

  const guardarProducto = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        sku: prodForm.sku.trim(),
        nombre: prodForm.nombre.trim(),
        descripcion: prodForm.descripcion.trim(),
        precio: Number(prodForm.precio),
        unidad_medida: prodForm.unidad_medida.trim() || 'unidad',
        proveedor_id: prodForm.proveedor_id || null,
      };
      if (prodForm.categoria_id) payload.categoria_id = Number(prodForm.categoria_id);

      if (editingProdId) {
        await apiFetch(`/api/productos/${editingProdId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        notifyOk('Producto actualizado correctamente.');
      } else {
        await apiFetch('/api/productos', { method: 'POST', body: JSON.stringify(payload) });
        notifyOk('Producto creado correctamente.');
      }
      setProdForm(EMPTY_PROD);
      setEditingProdId(null);
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const iniciarEdicionProd = (p) => {
    setEditingProdId(p.id);
    setProdForm({
      sku: p.sku || '',
      nombre: p.nombre || '',
      descripcion: p.descripcion || '',
      precio: String(p.precio ?? ''),
      unidad_medida: p.unidad_medida || 'unidad',
      categoria_id: p.categoria_id ? String(p.categoria_id) : '',
      proveedor_id: p.proveedor_id || '',
    });
  };

  const toggleActivoProd = async (p) => {
    try {
      if (p.activo !== false) {
        await apiFetch(`/api/productos/${p.id}`, { method: 'DELETE' });
        notifyOk(`Producto ${p.sku} dado de baja.`);
      } else {
        await apiFetch(`/api/productos/${p.id}`, { method: 'PATCH', body: JSON.stringify({ activo: true }) });
        notifyOk(`Producto ${p.sku} reactivado.`);
      }
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const guardarCategoria = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        nombre: catForm.nombre.trim(),
        descripcion: catForm.descripcion.trim() || null,
        parent_id: catForm.parent_id ? Number(catForm.parent_id) : null,
      };
      if (editingCatId) {
        await apiFetch(`/api/productos/categorias/${editingCatId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        notifyOk('Categoría actualizada correctamente.');
      } else {
        await apiFetch('/api/productos/categorias', { method: 'POST', body: JSON.stringify(payload) });
        notifyOk('Categoría creada correctamente.');
      }
      setCatForm(EMPTY_CAT);
      setEditingCatId(null);
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const eliminarCategoria = async (c) => {
    try {
      await apiFetch(`/api/productos/categorias/${c.id}`, { method: 'DELETE' });
      notifyOk(`Categoría "${c.nombre}" eliminada.`);
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const productosFiltrados = productos.filter((p) => {
    const q = filtro.trim().toLowerCase();
    if (!q) return true;
    return (p.sku || '').toLowerCase().includes(q)
      || (p.nombre || '').toLowerCase().includes(q)
      || (p.categoria || '').toLowerCase().includes(q);
  });

  return (
    <>
      <div className="subtabs">
        <button className={`subtab ${subtab === 'productos' ? 'active' : ''}`} onClick={() => setSubtab('productos')}>
          Productos ({productos.length})
        </button>
        <button className={`subtab ${subtab === 'categorias' ? 'active' : ''}`} onClick={() => setSubtab('categorias')}>
          Categorías ({categorias.length})
        </button>
      </div>

      {subtab === 'productos' && (
        <>
          {isAdmin && (
            <form className="card" onSubmit={guardarProducto}>
              <h3>{editingProdId ? 'Editar Producto' : 'Nuevo Producto'}</h3>
              <div className="row" style={{ marginBottom: '0.8rem' }}>
                <div className="field"><label>SKU</label><input value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} required /></div>
                <div className="field"><label>Nombre</label><input value={prodForm.nombre} onChange={(e) => setProdForm({ ...prodForm, nombre: e.target.value })} required /></div>
                <div className="field"><label>Precio (COP)</label><input type="number" min="0" step="0.01" value={prodForm.precio} onChange={(e) => setProdForm({ ...prodForm, precio: e.target.value })} required /></div>
                <div className="field"><label>Unidad</label><input value={prodForm.unidad_medida} onChange={(e) => setProdForm({ ...prodForm, unidad_medida: e.target.value })} /></div>
              </div>
              <div className="row">
                <div className="field">
                  <label>Categoría</label>
                  <select value={prodForm.categoria_id} onChange={(e) => setProdForm({ ...prodForm, categoria_id: e.target.value })}>
                    <option value="">General (por defecto)</option>
                    {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Proveedor principal (opcional)</label>
                  <select value={prodForm.proveedor_id} onChange={(e) => setProdForm({ ...prodForm, proveedor_id: e.target.value })}>
                    <option value="">Sin proveedor asignado</option>
                    {proveedores.map((pv) => <option key={pv.id} value={pv.id}>{pv.razon_social}</option>)}
                  </select>
                </div>
                <div className="field"><label>Descripción</label><input value={prodForm.descripcion} onChange={(e) => setProdForm({ ...prodForm, descripcion: e.target.value })} /></div>
                <div className="actions">
                  <button className="btn" type="submit">{editingProdId ? 'Guardar cambios' : 'Crear producto'}</button>
                  {editingProdId && (
                    <button type="button" className="btn btn-secondary" onClick={() => { setEditingProdId(null); setProdForm(EMPTY_PROD); }}>
                      Cancelar
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}

          <div className="card">
            <div className="row" style={{ marginBottom: '1rem', justifyContent: 'space-between' }}>
              <h3 style={{ marginBottom: 0 }}>Catálogo de Productos</h3>
              <div className="field" style={{ maxWidth: '280px' }}>
                <input placeholder="Buscar por SKU, nombre o categoría..." value={filtro} onChange={(e) => setFiltro(e.target.value)} />
              </div>
            </div>
            {!productosFiltrados.length ? <div className="empty">Sin productos</div> : (
              <div style={{ overflowX: 'auto' }}>
                <table>
                  <thead>
                    <tr>
                      <th>SKU</th><th>Nombre</th><th>Categoría</th><th>Precio</th><th>Unidad</th><th>Proveedor</th><th>Estado</th><th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productosFiltrados.map((p) => (
                      <tr key={p.id}>
                        <td><strong>{p.sku}</strong></td>
                        <td>{p.nombre}</td>
                        <td>{p.categoria || catMap[p.categoria_id] || 'General'}</td>
                        <td>{formatMoney(p.precio)}</td>
                        <td>{p.unidad_medida || 'unidad'}</td>
                        <td>{p.proveedor_id ? (provMap[p.proveedor_id] || p.proveedor_id.slice(0, 8)) : '—'}</td>
                        <td>
                          <span className={`badge ${p.activo !== false ? 'badge-ok' : 'badge-err'}`}>
                            {p.activo !== false ? 'Activo' : 'Baja'}
                          </span>
                        </td>
                        <td>
                          <div className="actions">
                            <button className="btn btn-secondary btn-sm" onClick={() => onOpenKardex(p.id)}>Kardex</button>
                            {isAdmin && (
                              <>
                                <button className="btn btn-secondary btn-sm" onClick={() => iniciarEdicionProd(p)}>Editar</button>
                                <button
                                  className={`btn btn-sm ${p.activo !== false ? 'btn-danger' : 'btn-success'}`}
                                  onClick={() => toggleActivoProd(p)}
                                >
                                  {p.activo !== false ? 'Dar de baja' : 'Reactivar'}
                                </button>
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
        </>
      )}

      {subtab === 'categorias' && (
        <>
          {isAdmin && (
            <form className="card" onSubmit={guardarCategoria}>
              <h3>{editingCatId ? 'Editar Categoría' : 'Nueva Categoría'}</h3>
              <div className="row">
                <div className="field"><label>Nombre</label><input value={catForm.nombre} onChange={(e) => setCatForm({ ...catForm, nombre: e.target.value })} required /></div>
                <div className="field"><label>Descripción</label><input value={catForm.descripcion} onChange={(e) => setCatForm({ ...catForm, descripcion: e.target.value })} /></div>
                <div className="field">
                  <label>Categoría padre (subcategoría)</label>
                  <select value={catForm.parent_id} onChange={(e) => setCatForm({ ...catForm, parent_id: e.target.value })}>
                    <option value="">Ninguna (Raíz)</option>
                    {categorias.filter((c) => c.id !== editingCatId).map((c) => (
                      <option key={c.id} value={c.id}>{c.nombre}</option>
                    ))}
                  </select>
                </div>
                <div className="actions">
                  <button className="btn" type="submit">{editingCatId ? 'Actualizar' : 'Crear categoría'}</button>
                  {editingCatId && (
                    <button type="button" className="btn btn-secondary" onClick={() => { setEditingCatId(null); setCatForm(EMPTY_CAT); }}>
                      Cancelar
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}

          <div className="card">
            <h3>Listado de Categorías</h3>
            {!categorias.length ? <div className="empty">Sin categorías registradas</div> : (
              <table>
                <thead>
                  <tr><th>ID</th><th>Nombre</th><th>Descripción</th><th>Categoría Padre</th>{isAdmin && <th>Acciones</th>}</tr>
                </thead>
                <tbody>
                  {categorias.map((c) => (
                    <tr key={c.id}>
                      <td>{c.id}</td>
                      <td><strong>{c.nombre}</strong></td>
                      <td>{c.descripcion || '—'}</td>
                      <td>{c.parent_id ? (catMap[c.parent_id] || `#${c.parent_id}`) : 'Raíz'}</td>
                      {isAdmin && (
                        <td>
                          <div className="actions">
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setEditingCatId(c.id);
                                setCatForm({ nombre: c.nombre, descripcion: c.descripcion || '', parent_id: c.parent_id ? String(c.parent_id) : '' });
                              }}
                            >
                              Editar
                            </button>
                            <button className="btn btn-danger btn-sm" onClick={() => eliminarCategoria(c)}>Eliminar</button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </>
  );
}
