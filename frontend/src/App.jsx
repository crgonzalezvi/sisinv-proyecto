import React, { useEffect, useState } from 'react';
import { apiFetch, clearToken, extractList, getToken, setToken } from './api';

function DynamicTable({ rows, emptyText = 'Sin registros', onAction, actionLabel, isActionDisabled }) {
  if (!rows.length) return <div className="empty">{emptyText}</div>;
  const cols = Object.keys(rows[0]).filter((k) => typeof rows[0][k] !== 'object' || rows[0][k] === null);

  return (
    <div style={{ overflowX: 'auto' }}>
      <table>
        <thead>
          <tr>
            {cols.map((c) => <th key={c}>{c}</th>)}
            {onAction && <th>Acción</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => {
            const disabled = isActionDisabled ? isActionDisabled(row) : false;
            return (
              <tr key={row.id || idx}>
                {cols.map((c) => <td key={c}>{String(row[c] ?? '—')}</td>)}
                {onAction && (
                  <td>
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={disabled}
                      onClick={() => onAction(row)}
                    >
                      {typeof actionLabel === 'function' ? actionLabel(row) : actionLabel}
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function App() {
  const [token, setTok] = useState(getToken());
  const [tab, setTab] = useState('dashboard');
  const [authMode, setAuthMode] = useState('login');

  // Auth
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [rolId, setRolId] = useState('1');
  const [email, setEmail] = useState('crgonzalezvi@unal.edu.co');
  const [password, setPassword] = useState('password123');
  const [authError, setAuthError] = useState('');
  const [loadingAuth, setLoadingAuth] = useState(false);

  // Datos
  const [productos, setProductos] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [ordenes, setOrdenes] = useState([]);
  const [error, setError] = useState('');
  const [okMsg, setOkMsg] = useState('');

  // Form Producto
  const [prodForm, setProdForm] = useState({ sku: '', nombre: '', descripcion: '', precio: '', categoria: 'General' });

  // Form Proveedor
  const [provForm, setProvForm] = useState({
    identificacion_tributaria: '', razon_social: '', contacto: '', correo: '', telefono: '', direccion: ''
  });

  // Form Bodega e Inventario
  const [bodegaForm, setBodegaForm] = useState({ nombre: '', ubicacion: '' });
  const [bodegaId, setBodegaId] = useState('1');
  const [productoId, setProductoId] = useState('');
  const [cantidad, setCantidad] = useState('5');
  const [stockData, setStockData] = useState(null);
  const [kardexRows, setKardexRows] = useState([]);
  const [loadingInv, setLoadingInv] = useState(false);

  // Form Orden
  const [ordenProvId, setOrdenProvId] = useState('');
  const [ordenProdId, setOrdenProdId] = useState('');
  const [ordenCant, setOrdenCant] = useState('10');
  const [ordenPrecio, setOrdenPrecio] = useState('100000');
  const [ordenBodegaRecepcion, setOrdenBodegaRecepcion] = useState('1');

  const handleLogout = () => {
    clearToken();
    setTok(null);
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    setLoadingAuth(true);
    try {
      const path = authMode === 'login' ? '/api/usuarios/login' : '/api/usuarios/registro';
      const payload = authMode === 'login'
        ? { email, password }
        : { nombre_completo: nombreCompleto, email, password, rol_id: Number(rolId) };

      const data = await apiFetch(path, { method: 'POST', body: JSON.stringify(payload) });
      const jwt = data?.access_token || data?.token;
      if (!jwt) throw new Error('El servidor no devolvió un token JWT.');
      setToken(jwt);
      setTok(jwt);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setLoadingAuth(false);
    }
  };

  const cargarTodo = async () => {
    setError('');
    const results = await Promise.allSettled([
      apiFetch('/api/productos'),
      apiFetch('/api/proveedores'),
      apiFetch('/api/ordenes'),
    ]);

    if (results.some((r) => r.status === 'rejected' && r.reason?.status === 401)) {
      handleLogout();
      return;
    }

    if (results[0].status === 'fulfilled') {
      const list = extractList(results[0].value);
      setProductos(list);
      if (list[0]?.id && !productoId) setProductoId(list[0].id);
      if (list[0]?.id && !ordenProdId) setOrdenProdId(list[0].id);
    }
    if (results[1].status === 'fulfilled') {
      const list = extractList(results[1].value);
      setProveedores(list);
      if (list[0]?.id && !ordenProvId) setOrdenProvId(list[0].id);
    }
    if (results[2].status === 'fulfilled') setOrdenes(extractList(results[2].value));
  };

  useEffect(() => {
    if (token) cargarTodo();
  }, [token]);

  const notifyOk = (msg) => { setError(''); setOkMsg(msg); };
  const notifyErr = (err) => {
    if (err.status === 401) return handleLogout();
    setOkMsg('');
    setError(err.message);
  };

  const crearProducto = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/productos', {
        method: 'POST',
        body: JSON.stringify({ ...prodForm, precio: Number(prodForm.precio) }),
      });
      setProdForm({ sku: '', nombre: '', descripcion: '', precio: '', categoria: 'General' });
      notifyOk('Producto creado correctamente.');
      await cargarTodo();
    } catch (err) { notifyErr(err); }
  };

  const crearProveedor = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/proveedores', { method: 'POST', body: JSON.stringify(provForm) });
      setProvForm({ identificacion_tributaria: '', razon_social: '', contacto: '', correo: '', telefono: '', direccion: '' });
      notifyOk('Proveedor creado correctamente.');
      await cargarTodo();
    } catch (err) { notifyErr(err); }
  };

  const crearBodega = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/inventario/bodegas', { method: 'POST', body: JSON.stringify(bodegaForm) });
      const newId = res?.id || res?.bodega?.id || res?.data?.id;
      setBodegaForm({ nombre: '', ubicacion: '' });
      if (newId) setBodegaId(String(newId));
      notifyOk(`Bodega creada correctamente${newId ? ` (ID: ${newId})` : ''}.`);
    } catch (err) { notifyErr(err); }
  };

  const consultarInventario = async (bId = bodegaId, pId = productoId) => {
    if (!pId) return;
    setError('');
    setLoadingInv(true);
    try {
      const [stockRes, kardexRes] = await Promise.all([
        apiFetch(`/api/inventario/bodegas/${bId}/productos/${pId}/stock`),
        apiFetch(`/api/inventario/bodegas/${bId}/productos/${pId}/kardex`),
      ]);
      setStockData(stockRes);
      setKardexRows(extractList(kardexRes));
    } catch (err) {
      notifyErr(err);
    } finally {
      setLoadingInv(false);
    }
  };

  const registrarEntrada = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/inventario/entradas', {
        method: 'POST',
        body: JSON.stringify({ bodega_id: Number(bodegaId), producto_id: productoId, cantidad: Number(cantidad) }),
      });
      notifyOk(`Entrada de ${cantidad} unidad(es) registrada.`);
      await consultarInventario();
    } catch (err) { notifyErr(err); }
  };

  const crearOrden = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/ordenes', {
        method: 'POST',
        body: JSON.stringify({
          proveedor_id: ordenProvId,
          detalles: [{
            producto_id: ordenProdId,
            cantidad_solicitada: parseInt(ordenCant, 10),
            precio_unitario: Number(ordenPrecio),
          }],
        }),
      });
      notifyOk('Orden de compra creada correctamente.');
      await cargarTodo();
    } catch (err) { notifyErr(err); }
  };

  const recibirOrden = async (row) => {
    try {
      await apiFetch(`/api/ordenes/${row.id}/recepciones`, {
        method: 'POST',
        body: JSON.stringify({ bodega_id: parseInt(ordenBodegaRecepcion, 10) }),
      });
      notifyOk(`Orden ${row.id.slice(0, 8)}... recibida en bodega #${ordenBodegaRecepcion}.`);
      await cargarTodo();
    } catch (err) { notifyErr(err); }
  };

  if (!token) {
    return (
      <div className="login-wrap">
        <form className="login-card" onSubmit={handleAuth}>
          <h1>SisInv</h1>
          <p>{authMode === 'login' ? 'Inicia sesión en el sistema' : 'Registra una nueva cuenta'}</p>
          {authError && <div className="alert alert-err">{authError}</div>}
          {authMode === 'register' && (
            <>
              <div className="field">
                <label>Nombre completo</label>
                <input value={nombreCompleto} onChange={(e) => setNombreCompleto(e.target.value)} required />
              </div>
              <div className="field">
                <label>Rol</label>
                <select value={rolId} onChange={(e) => setRolId(e.target.value)}>
                  <option value="1">Administrador (Rol 1)</option>
                  <option value="2">Operador (Rol 2)</option>
                </select>
              </div>
            </>
          )}
          <div className="field">
            <label>Correo electrónico</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label>Contraseña</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="btn" style={{ width: '100%' }} disabled={loadingAuth}>
            {loadingAuth ? 'Procesando...' : authMode === 'login' ? 'Iniciar sesión' : 'Registrarme'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%', marginTop: '0.6rem' }}
            onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthError(''); }}
          >
            {authMode === 'login' ? '¿No tienes cuenta? Regístrate' : 'Ya tengo cuenta — Iniciar sesión'}
          </button>
        </form>
      </div>
    );
  }

  const stockActual = stockData?.stock_actual ?? stockData?.stock ?? stockData?.cantidad ?? stockData?.data?.stock ?? '—';

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">SisInv v1.0</div>
        <button className={`nav-btn ${tab === 'dashboard' ? 'active' : ''}`} onClick={() => setTab('dashboard')}>Resumen</button>
        <button className={`nav-btn ${tab === 'productos' ? 'active' : ''}`} onClick={() => setTab('productos')}>Productos ({productos.length})</button>
        <button className={`nav-btn ${tab === 'proveedores' ? 'active' : ''}`} onClick={() => setTab('proveedores')}>Proveedores ({proveedores.length})</button>
        <button className={`nav-btn ${tab === 'inventario' ? 'active' : ''}`} onClick={() => setTab('inventario')}>Inventario & Kardex</button>
        <button className={`nav-btn ${tab === 'ordenes' ? 'active' : ''}`} onClick={() => setTab('ordenes')}>Órdenes ({ordenes.length})</button>
        <button className="nav-btn logout-btn" onClick={handleLogout}>Cerrar sesión</button>
      </aside>

      <main className="main">
        <div className="topbar">
          <h2>
            {tab === 'dashboard' && 'Panel General'}
            {tab === 'productos' && 'Catálogo de Productos'}
            {tab === 'proveedores' && 'Directorio de Proveedores'}
            {tab === 'inventario' && 'Control de Bodegas, Stock y Kardex'}
            {tab === 'ordenes' && 'Órdenes de Compra y Recepciones'}
          </h2>
          <button className="btn btn-secondary" onClick={cargarTodo}>Actualizar datos</button>
        </div>

        {error && <div className="alert alert-err">{error}</div>}
        {okMsg && <div className="alert alert-ok">{okMsg}</div>}

        {tab === 'dashboard' && (
          <>
            <div className="grid">
              <div className="card"><div className="stat-label">Productos</div><div className="stat-value">{productos.length}</div></div>
              <div className="card"><div className="stat-label">Proveedores</div><div className="stat-value">{proveedores.length}</div></div>
              <div className="card"><div className="stat-label">Órdenes</div><div className="stat-value">{ordenes.length}</div></div>
              <div className="card"><div className="stat-label">API Gateway</div><div className="stat-value" style={{ fontSize: '1.2rem', color: '#16a34a', marginTop: '0.6rem' }}>Conectado (JWT)</div></div>
            </div>
            <div className="card">
              <h3 style={{ marginBottom: '0.75rem' }}>Últimos productos</h3>
              <DynamicTable
                rows={productos.slice(0, 5)}
                actionLabel="Ver Kardex"
                onAction={(row) => {
                  const id = row.id || row.producto_id;
                  setProductoId(id);
                  setTab('inventario');
                  consultarInventario(bodegaId, id);
                }}
              />
            </div>
          </>
        )}

        {tab === 'productos' && (
          <>
            <form className="card" onSubmit={crearProducto}>
              <h3 style={{ marginBottom: '1rem' }}>Nuevo Producto</h3>
              <div className="row">
                <div className="field"><label>SKU</label><input value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} required /></div>
                <div className="field"><label>Nombre</label><input value={prodForm.nombre} onChange={(e) => setProdForm({ ...prodForm, nombre: e.target.value })} required /></div>
                <div className="field"><label>Precio</label><input type="number" min="0" value={prodForm.precio} onChange={(e) => setProdForm({ ...prodForm, precio: e.target.value })} required /></div>
                <div className="field"><label>Categoría</label><input value={prodForm.categoria} onChange={(e) => setProdForm({ ...prodForm, categoria: e.target.value })} /></div>
                <div className="field"><label>Descripción</label><input value={prodForm.descripcion} onChange={(e) => setProdForm({ ...prodForm, descripcion: e.target.value })} /></div>
                <button className="btn" type="submit">Crear producto</button>
              </div>
            </form>
            <div className="card">
              <DynamicTable
                rows={productos}
                actionLabel="Stock / Kardex"
                onAction={(row) => {
                  const id = row.id || row.producto_id;
                  setProductoId(id);
                  setTab('inventario');
                  consultarInventario(bodegaId, id);
                }}
              />
            </div>
          </>
        )}

        {tab === 'proveedores' && (
          <>
            <form className="card" onSubmit={crearProveedor}>
              <h3 style={{ marginBottom: '1rem' }}>Nuevo Proveedor</h3>
              <div className="row" style={{ marginBottom: '0.8rem' }}>
                <div className="field"><label>NIT / ID Tributaria</label><input value={provForm.identificacion_tributaria} onChange={(e) => setProvForm({ ...provForm, identificacion_tributaria: e.target.value })} required /></div>
                <div className="field"><label>Razón Social</label><input value={provForm.razon_social} onChange={(e) => setProvForm({ ...provForm, razon_social: e.target.value })} required /></div>
                <div className="field"><label>Contacto</label><input value={provForm.contacto} onChange={(e) => setProvForm({ ...provForm, contacto: e.target.value })} /></div>
              </div>
              <div className="row">
                <div className="field"><label>Correo</label><input type="email" value={provForm.correo} onChange={(e) => setProvForm({ ...provForm, correo: e.target.value })} /></div>
                <div className="field"><label>Teléfono</label><input value={provForm.telefono} onChange={(e) => setProvForm({ ...provForm, telefono: e.target.value })} /></div>
                <div className="field"><label>Dirección</label><input value={provForm.direccion} onChange={(e) => setProvForm({ ...provForm, direccion: e.target.value })} /></div>
                <button className="btn" type="submit">Crear proveedor</button>
              </div>
            </form>
            <div className="card">
              <DynamicTable rows={proveedores} />
            </div>
          </>
        )}

        {tab === 'inventario' && (
          <>
            <form className="card" onSubmit={crearBodega}>
              <h3 style={{ marginBottom: '1rem' }}>Crear Nueva Bodega</h3>
              <div className="row">
                <div className="field"><label>Nombre</label><input value={bodegaForm.nombre} onChange={(e) => setBodegaForm({ ...bodegaForm, nombre: e.target.value })} required /></div>
                <div className="field"><label>Ubicación</label><input value={bodegaForm.ubicacion} onChange={(e) => setBodegaForm({ ...bodegaForm, ubicacion: e.target.value })} required /></div>
                <button className="btn" type="submit">Crear bodega</button>
              </div>
            </form>

            <div className="card">
              <h3 style={{ marginBottom: '1rem' }}>Consultar Stock y Kardex</h3>
              <div className="row">
                <div className="field" style={{ maxWidth: '140px' }}>
                  <label>Bodega ID</label>
                  <input type="number" min="1" value={bodegaId} onChange={(e) => setBodegaId(e.target.value)} />
                </div>
                <div className="field">
                  <label>Producto</label>
                  <select value={productoId} onChange={(e) => setProductoId(e.target.value)}>
                    <option value="">Selecciona un producto...</option>
                    {productos.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.nombre}</option>)}
                  </select>
                </div>
                <button className="btn" onClick={() => consultarInventario()} disabled={loadingInv}>
                  {loadingInv ? 'Consultando...' : 'Consultar'}
                </button>
              </div>
            </div>

            <div className="grid">
              <div className="card">
                <div className="stat-label">Stock disponible (Bodega #{bodegaId})</div>
                <div className="stat-value">{String(stockActual)}</div>
              </div>
              <form className="card" onSubmit={registrarEntrada} style={{ gridColumn: 'span 2' }}>
                <h3 style={{ marginBottom: '0.8rem' }}>Registrar Entrada de Inventario</h3>
                <div className="row">
                  <div className="field" style={{ maxWidth: '160px' }}>
                    <label>Cantidad</label>
                    <input type="number" min="1" value={cantidad} onChange={(e) => setCantidad(e.target.value)} required />
                  </div>
                  <button className="btn" type="submit">Registrar entrada</button>
                </div>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginBottom: '0.75rem' }}>Historial Kardex</h3>
              <DynamicTable rows={kardexRows} emptyText="Consulta un producto para ver su historial." />
            </div>
          </>
        )}

        {tab === 'ordenes' && (
          <>
            <form className="card" onSubmit={crearOrden}>
              <h3 style={{ marginBottom: '1rem' }}>Nueva Orden de Compra</h3>
              <div className="row">
                <div className="field">
                  <label>Proveedor</label>
                  <select value={ordenProvId} onChange={(e) => setOrdenProvId(e.target.value)} required>
                    <option value="">Selecciona proveedor...</option>
                    {proveedores.map((pv) => <option key={pv.id} value={pv.id}>{pv.razon_social}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Producto</label>
                  <select value={ordenProdId} onChange={(e) => setOrdenProdId(e.target.value)} required>
                    <option value="">Selecciona producto...</option>
                    {productos.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.nombre}</option>)}
                  </select>
                </div>
                <div className="field" style={{ maxWidth: '120px' }}>
                  <label>Cantidad</label>
                  <input type="number" min="1" value={ordenCant} onChange={(e) => setOrdenCant(e.target.value)} required />
                </div>
                <div className="field" style={{ maxWidth: '150px' }}>
                  <label>Precio unitario</label>
                  <input type="number" min="0" value={ordenPrecio} onChange={(e) => setOrdenPrecio(e.target.value)} required />
                </div>
                <button className="btn" type="submit">Crear orden</button>
              </div>
            </form>

            <div className="card">
              <div className="row" style={{ marginBottom: '1rem', justifyContent: 'space-between' }}>
                <h3>Listado de Órdenes</h3>
                <div className="field" style={{ maxWidth: '180px' }}>
                  <label>Bodega para recibir</label>
                  <input type="number" min="1" value={ordenBodegaRecepcion} onChange={(e) => setOrdenBodegaRecepcion(e.target.value)} />
                </div>
              </div>
              <DynamicTable
                rows={ordenes}
                actionLabel={(row) => (row.estado === 'RECIBIDA' ? 'Recibida ✓' : 'Recibir en bodega')}
                isActionDisabled={(row) => row.estado === 'RECIBIDA'}
                onAction={recibirOrden}
              />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
