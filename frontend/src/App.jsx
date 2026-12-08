import React, { useEffect, useState } from 'react';
import { apiFetch, clearToken, extractList, getToken, setToken } from './api';

function DynamicTable({ rows, emptyText = 'Sin registros', onAction, actionLabel }) {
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
          {rows.map((row, idx) => (
            <tr key={row.id || idx}>
              {cols.map((c) => <td key={c}>{String(row[c] ?? '—')}</td>)}
              {onAction && (
                <td>
                  <button className="btn btn-secondary btn-sm" onClick={() => onAction(row)}>
                    {actionLabel}
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function App() {
  const [token, setTok] = useState(getToken());
  const [tab, setTab] = useState('dashboard');

  // Login
  const [email, setEmail] = useState('crgonzalezvi@unal.edu.co');
  const [password, setPassword] = useState('password123');
  const [authError, setAuthError] = useState('');
  const [loadingAuth, setLoadingAuth] = useState(false);

  // Datos de microservicios
  const [productos, setProductos] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [ordenes, setOrdenes] = useState([]);
  const [error, setError] = useState('');
  const [okMsg, setOkMsg] = useState('');

  // Inventario & Kardex
  const [bodegaId, setBodegaId] = useState('1');
  const [productoId, setProductoId] = useState('a5ee7415-57bf-4c6a-bcdb-ec6d2b848826');
  const [cantidad, setCantidad] = useState('5');
  const [stockData, setStockData] = useState(null);
  const [kardexRows, setKardexRows] = useState([]);
  const [loadingInv, setLoadingInv] = useState(false);

  const handleLogout = () => {
    clearToken();
    setTok(null);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setLoadingAuth(true);
    try {
      const data = await apiFetch('/api/usuarios/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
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
    }
    if (results[1].status === 'fulfilled') setProveedores(extractList(results[1].value));
    if (results[2].status === 'fulfilled') setOrdenes(extractList(results[2].value));
  };

  useEffect(() => {
    if (token) cargarTodo();
  }, [token]);

  const consultarInventario = async (bId = bodegaId, pId = productoId) => {
    if (!pId) return;
    setError('');
    setOkMsg('');
    setLoadingInv(true);
    try {
      const [stockRes, kardexRes] = await Promise.all([
        apiFetch(`/api/inventario/bodegas/${bId}/productos/${pId}/stock`),
        apiFetch(`/api/inventario/bodegas/${bId}/productos/${pId}/kardex`),
      ]);
      setStockData(stockRes);
      setKardexRows(extractList(kardexRes));
    } catch (err) {
      if (err.status === 401) return handleLogout();
      setError(err.message);
    } finally {
      setLoadingInv(false);
    }
  };

  const registrarEntrada = async (e) => {
    e.preventDefault();
    setError('');
    setOkMsg('');
    try {
      await apiFetch('/api/inventario/entradas', {
        method: 'POST',
        body: JSON.stringify({
          bodega_id: Number(bodegaId),
          producto_id: productoId,
          cantidad: Number(cantidad),
        }),
      });
      setOkMsg(`Entrada de ${cantidad} unidad(es) registrada correctamente.`);
      await consultarInventario();
    } catch (err) {
      if (err.status === 401) return handleLogout();
      setError(err.message);
    }
  };

  if (!token) {
    return (
      <div className="login-wrap">
        <form className="login-card" onSubmit={handleLogin}>
          <h1>SisInv</h1>
          <p>Sistema Distribuido de Gestión de Inventario</p>
          {authError && <div className="alert alert-err">{authError}</div>}
          <div className="field">
            <label>Correo electrónico</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="field">
            <label>Contraseña</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <button className="btn" style={{ width: '100%' }} disabled={loadingAuth}>
            {loadingAuth ? 'Ingresando...' : 'Iniciar sesión'}
          </button>
        </form>
      </div>
    );
  }

  const stockActual =
    stockData?.stock_actual ?? stockData?.stock ?? stockData?.cantidad ?? stockData?.data?.stock ?? '—';

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">SisInv v1.0</div>
        <button className={`nav-btn ${tab === 'dashboard' ? 'active' : ''}`} onClick={() => setTab('dashboard')}>
          Resumen
        </button>
        <button className={`nav-btn ${tab === 'productos' ? 'active' : ''}`} onClick={() => setTab('productos')}>
          Productos ({productos.length})
        </button>
        <button className={`nav-btn ${tab === 'inventario' ? 'active' : ''}`} onClick={() => setTab('inventario')}>
          Inventario & Kardex
        </button>
        <button className={`nav-btn ${tab === 'proveedores' ? 'active' : ''}`} onClick={() => setTab('proveedores')}>
          Proveedores ({proveedores.length})
        </button>
        <button className={`nav-btn ${tab === 'ordenes' ? 'active' : ''}`} onClick={() => setTab('ordenes')}>
          Órdenes ({ordenes.length})
        </button>
        <button className="nav-btn logout-btn" onClick={handleLogout}>
          Cerrar sesión
        </button>
      </aside>

      <main className="main">
        <div className="topbar">
          <h2>
            {tab === 'dashboard' && 'Panel General'}
            {tab === 'productos' && 'Catálogo de Productos'}
            {tab === 'inventario' && 'Control de Stock y Kardex'}
            {tab === 'proveedores' && 'Directorio de Proveedores'}
            {tab === 'ordenes' && 'Órdenes de Compra'}
          </h2>
          <button className="btn btn-secondary" onClick={cargarTodo}>Actualizar datos</button>
        </div>

        {error && <div className="alert alert-err">{error}</div>}
        {okMsg && <div className="alert alert-ok">{okMsg}</div>}

        {tab === 'dashboard' && (
          <>
            <div className="grid">
              <div className="card">
                <div className="stat-label">Productos registrados</div>
                <div className="stat-value">{productos.length}</div>
              </div>
              <div className="card">
                <div className="stat-label">Proveedores activos</div>
                <div className="stat-value">{proveedores.length}</div>
              </div>
              <div className="card">
                <div className="stat-label">Órdenes registradas</div>
                <div className="stat-value">{ordenes.length}</div>
              </div>
              <div className="card">
                <div className="stat-label">API Gateway</div>
                <div className="stat-value" style={{ fontSize: '1.2rem', color: '#16a34a', marginTop: '0.6rem' }}>
                  Conectado (JWT)
                </div>
              </div>
            </div>
            <div className="card">
              <h3 style={{ marginBottom: '0.75rem' }}>Últimos productos</h3>
              <DynamicTable
                rows={productos.slice(0, 5)}
                emptyText="No hay productos registrados."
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
          <div className="card">
            <DynamicTable
              rows={productos}
              emptyText="No hay productos disponibles."
              actionLabel="Stock / Kardex"
              onAction={(row) => {
                const id = row.id || row.producto_id;
                setProductoId(id);
                setTab('inventario');
                consultarInventario(bodegaId, id);
              }}
            />
          </div>
        )}

        {tab === 'inventario' && (
          <>
            <div className="card">
              <h3 style={{ marginBottom: '1rem' }}>Consultar Stock y Kardex</h3>
              <div className="row">
                <div className="field" style={{ maxWidth: '140px' }}>
                  <label>Bodega ID</label>
                  <input type="number" min="1" value={bodegaId} onChange={(e) => setBodegaId(e.target.value)} />
                </div>
                <div className="field">
                  <label>Producto ID (UUID)</label>
                  <input value={productoId} onChange={(e) => setProductoId(e.target.value)} list="lista-productos" />
                  <datalist id="lista-productos">
                    {productos.map((p) => (
                      <option key={p.id} value={p.id}>{p.nombre || p.sku || p.id}</option>
                    ))}
                  </datalist>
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
              <DynamicTable rows={kardexRows} emptyText="Consulta un producto para ver su historial de movimientos." />
            </div>
          </>
        )}

        {tab === 'proveedores' && (
          <div className="card">
            <DynamicTable rows={proveedores} emptyText="No hay proveedores registrados." />
          </div>
        )}

        {tab === 'ordenes' && (
          <div className="card">
            <DynamicTable rows={ordenes} emptyText="No hay órdenes registradas." />
          </div>
        )}
      </main>
    </div>
  );
}
