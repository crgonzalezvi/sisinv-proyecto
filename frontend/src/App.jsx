import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, clearToken, extractList, formatMoney, getToken, parseJwt } from './api';
import AuthView from './components/AuthView';
import CatalogoView from './components/CatalogoView';
import { BarrasHorizontales, Dona, StockVsMinimo } from './components/Graficos';
import InventarioView from './components/InventarioView';
import OrdenesView from './components/OrdenesView';
import ProveedoresView from './components/ProveedoresView';
import ReportesView from './components/ReportesView';
import UsuariosView from './components/UsuariosView';

export default function App() {
  const [token, setTok] = useState(getToken());
  const [usuario, setUsuario] = useState(null);
  const [tab, setTab] = useState('dashboard');

  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [bodegas, setBodegas] = useState([]);
  const [ordenes, setOrdenes] = useState([]);
  const [alertas, setAlertas] = useState([]);
  const [dashExistencias, setDashExistencias] = useState(null);
  const [dashRotacion, setDashRotacion] = useState(null);
  const [gatewayHealth, setGatewayHealth] = useState(null);

  const [kardexProdId, setKardexProdId] = useState('');
  const [error, setError] = useState('');
  const [okMsg, setOkMsg] = useState('');

  const [valorizacion, setValorizacion] = useState(null);
  const [autoRefresco, setAutoRefresco] = useState(true);
  const [actualizadoEn, setActualizadoEn] = useState(null);

  const claims = parseJwt(token);
  const rolId = Number(usuario?.rol_id ?? claims?.rol_id ?? 2);
  const isAdmin = rolId === 1;

  const handleLogout = async () => {
    try {
      if (getToken()) await apiFetch('/api/usuarios/logout', { method: 'POST' });
    } catch { /* sin bloqueo */ }
    clearToken();
    setTok(null);
    setUsuario(null);
    setTab('dashboard');
  };

  const notifyOk = (msg) => { setError(''); setOkMsg(msg); };
  const notifyErr = (err) => {
    if (err.status === 401) return handleLogout();
    setOkMsg('');
    setError(err.message);
  };

  const cargarTodo = async () => {
    setError('');
    const results = await Promise.allSettled([
      apiFetch('/api/usuarios/me'),
      apiFetch('/api/productos'),
      apiFetch('/api/productos/categorias'),
      apiFetch('/api/proveedores'),
      apiFetch('/api/inventario/bodegas'),
      apiFetch('/api/ordenes'),
      apiFetch('/api/inventario/alertas'),
      apiFetch('/api/reportes/existencias'),
      apiFetch('/api/reportes/rotacion?dias=30'),
      apiFetch('/api/health'),
      apiFetch('/api/reportes/valorizacion'),
    ]);

    if (results.some((r) => r.status === 'rejected' && r.reason?.status === 401)) {
      handleLogout();
      return;
    }

    if (results[0].status === 'fulfilled') setUsuario(results[0].value);
    if (results[1].status === 'fulfilled') {
      const list = extractList(results[1].value);
      setProductos(list);
    }
    if (results[2].status === 'fulfilled') setCategorias(extractList(results[2].value));
    if (results[3].status === 'fulfilled') {
      const list = extractList(results[3].value);
      setProveedores(list);
    }
    if (results[4].status === 'fulfilled') {
      const list = extractList(results[4].value);
      setBodegas(list);
    }
    if (results[5].status === 'fulfilled') setOrdenes(extractList(results[5].value));
    if (results[6].status === 'fulfilled') setAlertas(extractList(results[6].value));
    if (results[7].status === 'fulfilled') setDashExistencias(results[7].value);
    if (results[8].status === 'fulfilled') setDashRotacion(results[8].value);
    if (results[9].status === 'fulfilled') setGatewayHealth(results[9].value);
    if (results[10].status === 'fulfilled') setValorizacion(results[10].value);
    setActualizadoEn(new Date());
  };

  useEffect(() => {
    if (token) cargarTodo();
  }, [token]);

  // RF14: el dashboard se refresca solo (cada 30 s, con la pestana visible) sin recargar todo el catalogo.
  const refrescarDashboard = useCallback(async () => {
    const resultados = await Promise.allSettled([
      apiFetch('/api/reportes/existencias'),
      apiFetch('/api/reportes/rotacion?dias=30'),
      apiFetch('/api/reportes/valorizacion'),
      apiFetch('/api/inventario/alertas'),
      apiFetch('/api/health'),
    ]);
    if (resultados.some((r) => r.status === 'rejected' && r.reason?.status === 401)) return handleLogout();
    const [existencias, rotacion, valor, alertasNuevas, salud] = resultados;
    if (existencias.status === 'fulfilled') setDashExistencias(existencias.value);
    if (rotacion.status === 'fulfilled') setDashRotacion(rotacion.value);
    if (valor.status === 'fulfilled') setValorizacion(valor.value);
    if (alertasNuevas.status === 'fulfilled') setAlertas(extractList(alertasNuevas.value));
    if (salud.status === 'fulfilled') setGatewayHealth(salud.value);
    setActualizadoEn(new Date());
  }, []);
  const refrescarRef = useRef(refrescarDashboard);
  refrescarRef.current = refrescarDashboard;

  useEffect(() => {
    if (!token || tab !== 'dashboard' || !autoRefresco) return undefined;
    const id = setInterval(() => { if (!document.hidden) refrescarRef.current(); }, 30000);
    return () => clearInterval(id);
  }, [token, tab, autoRefresco]);

  if (!token) return <AuthView onAuthenticated={(jwt) => setTok(jwt)} />;

  const prodMap = Object.fromEntries(productos.map((p) => [p.id, p]));

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">SisInv v2.0</div>
        <div className="user-pill">
          <strong>{usuario?.nombre_completo || 'Usuario autenticado'}</strong>
          <span className={`badge ${isAdmin ? '' : 'badge-warn'}`}>
            {isAdmin ? 'Administrador (Rol 1)' : 'Operador (Rol 2)'}
          </span>
        </div>

        <button className={`nav-btn ${tab === 'dashboard' ? 'active' : ''}`} onClick={() => setTab('dashboard')}>Resumen (RF14)</button>
        <button className={`nav-btn ${tab === 'catalogo' ? 'active' : ''}`} onClick={() => setTab('catalogo')}>Productos & Categorías ({productos.length})</button>
        <button className={`nav-btn ${tab === 'proveedores' ? 'active' : ''}`} onClick={() => setTab('proveedores')}>Proveedores ({proveedores.length})</button>
        <button className={`nav-btn ${tab === 'inventario' ? 'active' : ''}`} onClick={() => setTab('inventario')}>
          Inventario & Bodegas {alertas.length > 0 ? `(${alertas.length}!)` : ''}
        </button>
        <button className={`nav-btn ${tab === 'ordenes' ? 'active' : ''}`} onClick={() => setTab('ordenes')}>Órdenes ({ordenes.length})</button>
        <button className={`nav-btn ${tab === 'reportes' ? 'active' : ''}`} onClick={() => setTab('reportes')}>Reportes (RF11)</button>
        <button className={`nav-btn ${tab === 'usuarios' ? 'active' : ''}`} onClick={() => setTab('usuarios')}>
          {isAdmin ? 'Usuarios y Seguridad' : 'Mi Seguridad'}
        </button>

        <button className="nav-btn logout-btn" onClick={handleLogout}>Cerrar sesión</button>
      </aside>

      <main className="main">
        <div className="topbar">
          <h2>
            {tab === 'dashboard' && 'Panel Ejecutivo de Inventario (RF14)'}
            {tab === 'catalogo' && 'Catálogo de Productos y Categorías'}
            {tab === 'proveedores' && 'Directorio de Proveedores y Asociaciones'}
            {tab === 'inventario' && 'Operaciones de Inventario, Traslados y Auditoría'}
            {tab === 'ordenes' && 'Órdenes de Compra y Recepciones'}
            {tab === 'reportes' && 'Centro de Reportes Analíticos (RF11)'}
            {tab === 'usuarios' && (isAdmin ? 'Gestión de Usuarios (RF07) y Seguridad' : 'Seguridad de mi Cuenta')}
          </h2>
          <div className="row" style={{ gap: '1rem' }}>
            {tab === 'dashboard' && (
              <div className="live">
                <span className={`live-dot ${autoRefresco ? '' : 'off'}`} />
                <span>{actualizadoEn ? `Actualizado ${actualizadoEn.toLocaleTimeString('es-CO')}` : 'Sin actualizar'}</span>
                <label>
                  <input type="checkbox" checked={autoRefresco} onChange={(e) => setAutoRefresco(e.target.checked)} />
                  Automático (30 s)
                </label>
              </div>
            )}
            <button className="btn btn-secondary" onClick={cargarTodo}>Actualizar datos</button>
          </div>
        </div>

        {error && <div className="alert alert-err">{error}</div>}
        {okMsg && <div className="alert alert-ok">{okMsg}</div>}

        {tab === 'dashboard' && (
          <>
            <div className="grid">
              <div className="card">
                <div className="stat-label">Valor Total del Inventario</div>
                <div className="stat-value">{formatMoney(dashExistencias?.resumen?.valor_total_inventario)}</div>
                <div className="stat-sub">{dashExistencias?.resumen?.unidades_totales ?? 0} unidades en {bodegas.length} bodega(s)</div>
              </div>
              <div className="card">
                <div className="stat-label">Quiebres / Alertas Stock Bajo</div>
                <div className="stat-value" style={{ color: (dashExistencias?.resumen?.quiebres_stock || alertas.length) ? '#dc2626' : '#16a34a' }}>
                  {dashExistencias?.resumen?.quiebres_stock ?? 0} / {alertas.length}
                </div>
                <div className="stat-sub">Quiebres totales / Bajo umbral mínimo</div>
              </div>
              <div className="card">
                <div className="stat-label">Índice Rotación (30 días)</div>
                <div className="stat-value">{dashRotacion?.resumen?.indice_rotacion_promedio ?? 0}</div>
                <div className="stat-sub">Entradas: {dashRotacion?.resumen?.entradas_totales ?? 0} · Salidas: {dashRotacion?.resumen?.salidas_totales ?? 0}</div>
              </div>
              <div className="card">
                <div className="stat-label">Gateway & Circuit Breaker</div>
                <div className="stat-value" style={{ fontSize: '1.25rem', color: '#16a34a' }}>
                  {gatewayHealth?.status === 'UP' ? 'Conectado (UP)' : 'Conectado (JWT)'}
                </div>
                <div className="stat-sub">Productos: {productos.length} · Proveedores: {proveedores.length} · Órdenes: {ordenes.length}</div>
              </div>
            </div>

            <div className="grid-graficos">
              <div className="card">
                <h3>Valor del inventario por bodega</h3>
                <BarrasHorizontales
                  datos={(valorizacion?.por_bodega || []).map((b) => ({ clave: b.bodega_id, etiqueta: b.bodega, valor: b.valor_total }))}
                  formato={formatMoney}
                  vacio="Aún no hay stock valorizado."
                />
              </div>
              <div className="card">
                <h3>Valor por categoría</h3>
                <Dona
                  datos={Object.entries(
                    (dashExistencias?.existencias || []).reduce((acc, e) => ({ ...acc, [e.categoria]: (acc[e.categoria] || 0) + e.valor_total }), {})
                  ).map(([etiqueta, valor]) => ({ etiqueta, valor })).sort((a, b) => b.valor - a.valor).slice(0, 6)}
                  formato={formatMoney}
                  vacio="Aún no hay stock valorizado."
                />
              </div>
              <div className="card">
                <h3>Rotación: más salidas (30 días)</h3>
                <BarrasHorizontales
                  datos={(dashRotacion?.productos || []).filter((p) => p.salidas > 0).sort((a, b) => b.salidas - a.salidas).slice(0, 5)
                    .map((p) => ({ clave: p.producto_id, etiqueta: p.nombre || p.sku, valor: p.salidas }))}
                  formato={(v) => `${v} u.`}
                  vacio="Sin salidas en los últimos 30 días."
                />
              </div>
              <div className="card">
                <h3>Stock bajo el mínimo</h3>
                <StockVsMinimo
                  items={alertas.slice(0, 6).map((a) => ({
                    etiqueta: `${prodMap[a.producto_id]?.nombre || a.producto_id.slice(0, 8)} · ${a.bodega}`,
                    stock: a.stock,
                    minimo: a.stock_minimo,
                  }))}
                />
              </div>
            </div>

            {alertas.length > 0 && (
              <div className="card">
                <h3>Alertas Urgentes de Stock Bajo</h3>
                <table>
                  <thead>
                    <tr><th>Bodega</th><th>Producto</th><th>Stock</th><th>Mínimo</th><th>Faltante</th></tr>
                  </thead>
                  <tbody>
                    {alertas.slice(0, 5).map((a, i) => (
                      <tr key={i}>
                        <td>{a.bodega}</td>
                        <td>{prodMap[a.producto_id]?.sku || a.producto_id.slice(0, 8)} — {prodMap[a.producto_id]?.nombre || ''}</td>
                        <td>{a.stock}</td>
                        <td>{a.stock_minimo}</td>
                        <td><span className="badge badge-err">-{a.faltante}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="card">
              <h3>Top Rotación de Productos (Últimos 30 días)</h3>
              {!(dashRotacion?.productos?.length) ? <div className="empty">Sin movimientos registrados aún.</div> : (
                <table>
                  <thead>
                    <tr><th>SKU</th><th>Producto</th><th>Stock</th><th>Entradas</th><th>Salidas</th><th>Índice</th><th>Clasificación</th></tr>
                  </thead>
                  <tbody>
                    {dashRotacion.productos.slice(0, 5).map((p) => (
                      <tr key={p.producto_id}>
                        <td><strong>{p.sku}</strong></td>
                        <td>{p.nombre}</td>
                        <td>{p.stock_actual}</td>
                        <td>{p.entradas}</td>
                        <td>{p.salidas}</td>
                        <td>{p.indice_rotacion}</td>
                        <td><span className="badge">{p.clasificacion}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </>
        )}

        {tab === 'catalogo' && (
          <CatalogoView
            isAdmin={isAdmin}
            productos={productos}
            categorias={categorias}
            proveedores={proveedores}
            onReload={cargarTodo}
            onOpenKardex={(id) => { setKardexProdId(id); setTab('inventario'); }}
            notifyOk={notifyOk}
            notifyErr={notifyErr}
          />
        )}

        {tab === 'proveedores' && (
          <ProveedoresView
            isAdmin={isAdmin}
            proveedores={proveedores}
            productos={productos}
            onReload={cargarTodo}
            notifyOk={notifyOk}
            notifyErr={notifyErr}
          />
        )}

        {tab === 'inventario' && (
          <InventarioView
            isAdmin={isAdmin}
            bodegas={bodegas}
            productos={productos}
            alertas={alertas}
            onReload={cargarTodo}
            notifyOk={notifyOk}
            notifyErr={notifyErr}
            initialProductoId={kardexProdId}
          />
        )}

        {tab === 'ordenes' && (
          <OrdenesView
            isAdmin={isAdmin}
            ordenes={ordenes}
            proveedores={proveedores}
            productos={productos}
            bodegas={bodegas}
            onReload={cargarTodo}
            notifyOk={notifyOk}
            notifyErr={notifyErr}
          />
        )}

        {tab === 'reportes' && <ReportesView bodegas={bodegas} notifyErr={notifyErr} />}

        {tab === 'usuarios' && (
          <UsuariosView
            isAdmin={isAdmin}
            usuarioActual={usuario}
            onLogout={handleLogout}
            notifyOk={notifyOk}
            notifyErr={notifyErr}
          />
        )}
      </main>
    </div>
  );
}
