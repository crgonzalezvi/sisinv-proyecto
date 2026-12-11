import React, { useEffect, useState } from 'react';
import { apiFetch, extractList } from '../api';

export default function InventarioView({
  isAdmin, bodegas, productos, alertas, onReload, notifyOk, notifyErr, initialProductoId,
}) {
  const [subtab, setSubtab] = useState('operaciones'); // operaciones | bodegas | traslados | alertas | movimientos

  const [bodegaId, setBodegaId] = useState(bodegas[0]?.id ? String(bodegas[0].id) : '1');
  const [productoId, setProductoId] = useState(initialProductoId || productos[0]?.id || '');
  const [stockData, setStockData] = useState(null);
  const [kardexRows, setKardexRows] = useState([]);
  const [stockMinInput, setStockMinInput] = useState('5');

  // Operación unificada: ENTRADA | SALIDA | AJUSTE | DEVOLUCION
  const [opTipo, setOpTipo] = useState('ENTRADA');
  const [opCantidad, setOpCantidad] = useState('5');
  const [opMotivo, setOpMotivo] = useState('');
  const [opDevTipo, setOpDevTipo] = useState('CLIENTE');
  const [opReferencia, setOpReferencia] = useState('');

  // Bodegas CRUD
  const [nuevaBodega, setNuevaBodega] = useState('');
  const [editBodegaId, setEditBodegaId] = useState(null);
  const [editBodegaNombre, setEditBodegaNombre] = useState('');

  // Traslados RF15
  const [traslados, setTraslados] = useState([]);
  const [trOrigen, setTrOrigen] = useState(bodegas[0]?.id ? String(bodegas[0].id) : '1');
  const [trDestino, setTrDestino] = useState(bodegas[1]?.id ? String(bodegas[1].id) : '');
  const [trProdId, setTrProdId] = useState(productos[0]?.id || '');
  const [trCant, setTrCant] = useState('5');
  const [trMotivo, setTrMotivo] = useState('');

  // Historial Global RF10
  const [movs, setMovs] = useState([]);
  const [movTotal, setMovTotal] = useState(0);
  const [movFiltro, setMovFiltro] = useState({ bodega_id: '', producto_id: '', tipo: '', desde: '', hasta: '' });

  const prodMap = Object.fromEntries(productos.map((p) => [p.id, p]));
  const bodMap = Object.fromEntries(bodegas.map((b) => [b.id, b.nombre]));

  useEffect(() => {
    if (initialProductoId) {
      setProductoId(initialProductoId);
      setSubtab('operaciones');
      consultarKardex(bodegaId, initialProductoId);
    }
  }, [initialProductoId]);

  useEffect(() => {
    if (bodegas.length && !bodegas.some((b) => String(b.id) === String(bodegaId))) {
      setBodegaId(String(bodegas[0].id));
    }
    if (bodegas.length && !trOrigen) setTrOrigen(String(bodegas[0].id));
    if (bodegas.length > 1 && !trDestino) setTrDestino(String(bodegas[1].id));
  }, [bodegas]);

  const consultarKardex = async (bId = bodegaId, pId = productoId) => {
    if (!bId || !pId) return;
    try {
      const [stockRes, kardexRes] = await Promise.all([
        apiFetch(`/api/inventario/bodegas/${bId}/productos/${pId}/stock`),
        apiFetch(`/api/inventario/bodegas/${bId}/productos/${pId}/kardex`),
      ]);
      setStockData(stockRes);
      setStockMinInput(String(stockRes?.stock_minimo ?? 0));
      setKardexRows(extractList(kardexRes));
    } catch (err) {
      notifyErr(err);
    }
  };

  const ejecutarOperacion = async (e) => {
    e.preventDefault();
    try {
      const bId = Number(bodegaId);
      const qty = Number(opCantidad);
      if (opTipo === 'ENTRADA') {
        await apiFetch('/api/inventario/entradas', {
          method: 'POST', body: JSON.stringify({ bodega_id: bId, producto_id: productoId, cantidad: qty }),
        });
      } else if (opTipo === 'SALIDA') {
        await apiFetch('/api/inventario/salidas', {
          method: 'POST', body: JSON.stringify({ bodega_id: bId, producto_id: productoId, cantidad: qty, motivo: opMotivo || null }),
        });
      } else if (opTipo === 'AJUSTE') {
        await apiFetch('/api/inventario/ajustes', {
          method: 'POST', body: JSON.stringify({ bodega_id: bId, producto_id: productoId, cantidad_real: qty, motivo: opMotivo }),
        });
      } else if (opTipo === 'DEVOLUCION') {
        await apiFetch('/api/inventario/devoluciones', {
          method: 'POST',
          body: JSON.stringify({
            tipo: opDevTipo, bodega_id: bId, producto_id: productoId, cantidad: qty,
            motivo: opMotivo, ...(opReferencia.trim() ? { referencia: opReferencia.trim() } : {}),
          }),
        });
      }
      notifyOk(`Movimiento (${opTipo}) registrado correctamente.`);
      setOpMotivo('');
      setOpReferencia('');
      await Promise.all([consultarKardex(), onReload()]);
    } catch (err) {
      notifyErr(err);
    }
  };

  const fijarStockMinimo = async (e) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/inventario/bodegas/${bodegaId}/productos/${productoId}/stock-minimo`, {
        method: 'PUT',
        body: JSON.stringify({ stock_minimo: Number(stockMinInput) }),
      });
      notifyOk(`Stock mínimo actualizado a ${stockMinInput}.`);
      await Promise.all([consultarKardex(), onReload()]);
    } catch (err) {
      notifyErr(err);
    }
  };

  const crearBodega = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/inventario/bodegas', {
        method: 'POST', body: JSON.stringify({ nombre: nuevaBodega.trim() }),
      });
      setNuevaBodega('');
      notifyOk(`Bodega "${res.nombre}" creada (ID: ${res.id}).`);
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const renombrarBodega = async (id) => {
    try {
      await apiFetch(`/api/inventario/bodegas/${id}`, {
        method: 'PATCH', body: JSON.stringify({ nombre: editBodegaNombre.trim() }),
      });
      setEditBodegaId(null);
      notifyOk('Bodega renombrada.');
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const eliminarBodega = async (id) => {
    try {
      await apiFetch(`/api/inventario/bodegas/${id}`, { method: 'DELETE' });
      notifyOk('Bodega eliminada.');
      await onReload();
    } catch (err) {
      notifyErr(err);
    }
  };

  const cargarTraslados = async () => {
    try {
      const data = await apiFetch('/api/inventario/traslados');
      setTraslados(extractList(data));
    } catch (err) {
      notifyErr(err);
    }
  };

  const crearTraslado = async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/inventario/traslados', {
        method: 'POST',
        body: JSON.stringify({
          bodega_origen_id: Number(trOrigen),
          bodega_destino_id: Number(trDestino),
          motivo: trMotivo.trim() || null,
          detalles: [{ producto_id: trProdId, cantidad: Number(trCant) }],
        }),
      });
      setTrMotivo('');
      notifyOk('Traslado planificado en estado PENDIENTE.');
      await cargarTraslados();
    } catch (err) {
      notifyErr(err);
    }
  };

  const accionarTraslado = async (id, accion) => {
    try {
      await apiFetch(`/api/inventario/traslados/${id}/${accion}`, { method: 'POST' });
      notifyOk(`Traslado #${id}: acción "${accion}" ejecutada.`);
      await Promise.all([cargarTraslados(), onReload()]);
    } catch (err) {
      notifyErr(err);
    }
  };

  const cargarMovimientos = async () => {
    try {
      const qs = new URLSearchParams();
      Object.entries(movFiltro).forEach(([k, v]) => { if (v) qs.set(k, v); });
      qs.set('limite', '100');
      const res = await apiFetch(`/api/inventario/movimientos?${qs.toString()}`);
      setMovs(res?.movimientos || []);
      setMovTotal(res?.total ?? 0);
    } catch (err) {
      notifyErr(err);
    }
  };

  useEffect(() => {
    if (subtab === 'traslados') cargarTraslados();
    if (subtab === 'movimientos') cargarMovimientos();
  }, [subtab]);

  return (
    <>
      <div className="subtabs">
        <button className={`subtab ${subtab === 'operaciones' ? 'active' : ''}`} onClick={() => setSubtab('operaciones')}>
          Stock, Kardex y Operaciones
        </button>
        <button className={`subtab ${subtab === 'traslados' ? 'active' : ''}`} onClick={() => setSubtab('traslados')}>
          Traslados entre Bodegas
        </button>
        <button className={`subtab ${subtab === 'alertas' ? 'active' : ''}`} onClick={() => setSubtab('alertas')}>
          Alertas Stock Bajo ({alertas.length})
        </button>
        <button className={`subtab ${subtab === 'movimientos' ? 'active' : ''}`} onClick={() => setSubtab('movimientos')}>
          Historial Global (Auditoría)
        </button>
        <button className={`subtab ${subtab === 'bodegas' ? 'active' : ''}`} onClick={() => setSubtab('bodegas')}>
          Bodegas ({bodegas.length})
        </button>
      </div>

      {subtab === 'operaciones' && (
        <>
          <div className="card">
            <h3>Consultar Stock y Kardex</h3>
            <div className="row">
              <div className="field">
                <label>Bodega</label>
                <select value={bodegaId} onChange={(e) => setBodegaId(e.target.value)}>
                  {bodegas.map((b) => <option key={b.id} value={b.id}>#{b.id} — {b.nombre}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Producto</label>
                <select value={productoId} onChange={(e) => setProductoId(e.target.value)}>
                  <option value="">Selecciona producto...</option>
                  {productos.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.nombre}</option>)}
                </select>
              </div>
              <button className="btn" onClick={() => consultarKardex()}>Consultar</button>
            </div>
          </div>

          <div className="grid">
            <div className="card">
              <div className="stat-label">Stock disponible ({bodMap[Number(bodegaId)] || `#${bodegaId}`})</div>
              <div className="stat-value">{stockData ? stockData.stock : '—'}</div>
              {stockData && (
                <div className="stat-sub">
                  Mínimo configurado: <strong>{stockData.stock_minimo}</strong>{' '}
                  {stockData.alerta_stock_bajo && <span className="badge badge-err">Stock Bajo</span>}
                </div>
              )}
            </div>

            {isAdmin && (
              <form className="card" onSubmit={fijarStockMinimo}>
                <h3>Umbral de Stock Mínimo (RF09)</h3>
                <div className="row">
                  <div className="field">
                    <label>Mínimo</label>
                    <input type="number" min="0" value={stockMinInput} onChange={(e) => setStockMinInput(e.target.value)} required />
                  </div>
                  <button className="btn btn-secondary" type="submit" disabled={!productoId}>Fijar mínimo</button>
                </div>
              </form>
            )}
          </div>

          <form className="card" onSubmit={ejecutarOperacion}>
            <h3>Registrar Movimiento de Inventario</h3>
            <div className="row" style={{ marginBottom: '0.8rem' }}>
              <div className="field">
                <label>Tipo de operación</label>
                <select value={opTipo} onChange={(e) => setOpTipo(e.target.value)}>
                  <option value="ENTRADA">Entrada de inventario</option>
                  <option value="SALIDA">Salida de inventario</option>
                  <option value="DEVOLUCION">Devolución (Cliente / Proveedor)</option>
                  {isAdmin && <option value="AJUSTE">Ajuste por conteo físico (Solo Admin)</option>}
                </select>
              </div>
              {opTipo === 'DEVOLUCION' && (
                <div className="field">
                  <label>Origen devolución</label>
                  <select value={opDevTipo} onChange={(e) => setOpDevTipo(e.target.value)}>
                    <option value="CLIENTE">Cliente (Reingresa stock +)</option>
                    <option value="PROVEEDOR">Proveedor (Descuenta stock -)</option>
                  </select>
                </div>
              )}
              <div className="field" style={{ maxWidth: '170px' }}>
                <label>{opTipo === 'AJUSTE' ? 'Cantidad real final' : 'Cantidad'}</label>
                <input type="number" min={opTipo === 'AJUSTE' ? '0' : '1'} value={opCantidad} onChange={(e) => setOpCantidad(e.target.value)} required />
              </div>
            </div>
            <div className="row">
              {opTipo !== 'ENTRADA' && (
                <div className="field">
                  <label>Motivo {opTipo === 'AJUSTE' || opTipo === 'DEVOLUCION' ? '(obligatorio)' : '(opcional)'}</label>
                  <input
                    value={opMotivo}
                    onChange={(e) => setOpMotivo(e.target.value)}
                    required={opTipo === 'AJUSTE' || opTipo === 'DEVOLUCION'}
                    placeholder="Ej. Conteo físico mensual, venta, producto defectuoso..."
                  />
                </div>
              )}
              {opTipo === 'DEVOLUCION' && (
                <div className="field" style={{ maxWidth: '220px' }}>
                  <label>Referencia (opcional)</label>
                  <input value={opReferencia} onChange={(e) => setOpReferencia(e.target.value)} placeholder="Ej. FAC-1042" />
                </div>
              )}
              <button className="btn" type="submit" disabled={!productoId}>Registrar {opTipo.toLowerCase()}</button>
            </div>
          </form>

          <div className="card">
            <h3>Kardex del Producto Seleccionado</h3>
            {!kardexRows.length ? <div className="empty">Consulta un producto para ver su Kardex.</div> : (
              <div style={{ overflowX: 'auto' }}>
                <table>
                  <thead>
                    <tr><th>ID</th><th>Fecha</th><th>Tipo</th><th>Delta</th><th>Saldo</th><th>Motivo</th><th>Referencia</th></tr>
                  </thead>
                  <tbody>
                    {kardexRows.map((m) => (
                      <tr key={m.id}>
                        <td>{m.id}</td>
                        <td>{m.fecha}</td>
                        <td><span className="badge">{m.tipo_movimiento}</span></td>
                        <td style={{ color: m.cantidad_delta >= 0 ? '#16a34a' : '#dc2626', fontWeight: 700 }}>
                          {m.cantidad_delta > 0 ? `+${m.cantidad_delta}` : m.cantidad_delta}
                        </td>
                        <td><strong>{m.saldo_posterior}</strong></td>
                        <td>{m.motivo || '—'}</td>
                        <td>{m.referencia || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {subtab === 'traslados' && (
        <>
          <form className="card" onSubmit={crearTraslado}>
            <h3>Planificar Traslado entre Bodegas (RF15)</h3>
            <div className="row">
              <div className="field">
                <label>Bodega Origen</label>
                <select value={trOrigen} onChange={(e) => setTrOrigen(e.target.value)} required>
                  {bodegas.map((b) => <option key={b.id} value={b.id}>#{b.id} — {b.nombre}</option>)}
                </select>
              </div>
              <div className="field">
                <label>Bodega Destino</label>
                <select value={trDestino} onChange={(e) => setTrDestino(e.target.value)} required>
                  <option value="">Selecciona destino...</option>
                  {bodegas.filter((b) => String(b.id) !== String(trOrigen)).map((b) => (
                    <option key={b.id} value={b.id}>#{b.id} — {b.nombre}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Producto</label>
                <select value={trProdId} onChange={(e) => setTrProdId(e.target.value)} required>
                  <option value="">Selecciona producto...</option>
                  {productos.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.nombre}</option>)}
                </select>
              </div>
              <div className="field" style={{ maxWidth: '120px' }}>
                <label>Cantidad</label>
                <input type="number" min="1" value={trCant} onChange={(e) => setTrCant(e.target.value)} required />
              </div>
              <div className="field">
                <label>Motivo</label>
                <input value={trMotivo} onChange={(e) => setTrMotivo(e.target.value)} placeholder="Reabastecimiento sucursal" />
              </div>
              <button className="btn" type="submit">Planificar traslado</button>
            </div>
          </form>

          <div className="card">
            <h3>Listado de Traslados</h3>
            {!traslados.length ? <div className="empty">No hay traslados registrados.</div> : (
              <div style={{ overflowX: 'auto' }}>
                <table>
                  <thead>
                    <tr><th>ID</th><th>Origen → Destino</th><th>Productos</th><th>Motivo</th><th>Estado</th><th>Acciones</th></tr>
                  </thead>
                  <tbody>
                    {traslados.map((t) => (
                      <tr key={t.id}>
                        <td>#{t.id}</td>
                        <td>{bodMap[t.bodega_origen_id] || t.bodega_origen_id} → {bodMap[t.bodega_destino_id] || t.bodega_destino_id}</td>
                        <td>
                          {(t.detalles || []).map((d) => `${prodMap[d.producto_id]?.sku || d.producto_id.slice(0, 6)} (x${d.cantidad})`).join(', ')}
                        </td>
                        <td>{t.motivo || '—'}</td>
                        <td>
                          <span className={`badge ${
                            t.estado === 'CONFIRMADO' ? 'badge-ok' :
                            t.estado === 'CANCELADO' ? 'badge-err' :
                            t.estado === 'EN_TRANSITO' ? 'badge-warn' : ''
                          }`}>{t.estado}</span>
                        </td>
                        <td>
                          <div className="actions">
                            {t.estado === 'PENDIENTE' && (
                              <button className="btn btn-sm" onClick={() => accionarTraslado(t.id, 'ejecutar')}>Ejecutar (Despachar)</button>
                            )}
                            {t.estado === 'EN_TRANSITO' && (
                              <button className="btn btn-success btn-sm" onClick={() => accionarTraslado(t.id, 'confirmar')}>Confirmar recepción</button>
                            )}
                            {(t.estado === 'PENDIENTE' || t.estado === 'EN_TRANSITO') && (
                              <button className="btn btn-danger btn-sm" onClick={() => accionarTraslado(t.id, 'cancelar')}>Cancelar</button>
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

      {subtab === 'alertas' && (
        <div className="card">
          <h3>Alertas de Stock Bajo (RF09)</h3>
          {!alertas.length ? (
            <div className="alert alert-ok">Todos los productos se encuentran por encima de su stock mínimo configurado.</div>
          ) : (
            <table>
              <thead>
                <tr><th>Bodega</th><th>SKU</th><th>Producto</th><th>Stock actual</th><th>Stock mínimo</th><th>Faltante</th></tr>
              </thead>
              <tbody>
                {alertas.map((a, i) => {
                  const p = prodMap[a.producto_id];
                  return (
                    <tr key={`${a.bodega_id}-${a.producto_id}-${i}`}>
                      <td>{a.bodega}</td>
                      <td><strong>{p?.sku || a.producto_id.slice(0, 8)}</strong></td>
                      <td>{p?.nombre || a.producto_id}</td>
                      <td>{a.stock}</td>
                      <td>{a.stock_minimo}</td>
                      <td><span className="badge badge-err">-{a.faltante}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subtab === 'movimientos' && (
        <div className="card">
          <h3>Historial Global de Movimientos (RF10 — Total: {movTotal})</h3>
          <div className="row" style={{ marginBottom: '1rem' }}>
            <div className="field">
              <label>Bodega</label>
              <select value={movFiltro.bodega_id} onChange={(e) => setMovFiltro({ ...movFiltro, bodega_id: e.target.value })}>
                <option value="">Todas</option>
                {bodegas.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Producto</label>
              <select value={movFiltro.producto_id} onChange={(e) => setMovFiltro({ ...movFiltro, producto_id: e.target.value })}>
                <option value="">Todos</option>
                {productos.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.nombre}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Tipo</label>
              <select value={movFiltro.tipo} onChange={(e) => setMovFiltro({ ...movFiltro, tipo: e.target.value })}>
                <option value="">Todos</option>
                {['ENTRADA', 'SALIDA', 'AJUSTE', 'DEVOLUCION_CLIENTE', 'DEVOLUCION_PROVEEDOR', 'TRASLADO_SALIDA', 'TRASLADO_ENTRADA', 'TRASLADO_REVERSO'].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="field"><label>Desde</label><input type="date" value={movFiltro.desde} onChange={(e) => setMovFiltro({ ...movFiltro, desde: e.target.value })} /></div>
            <div className="field"><label>Hasta</label><input type="date" value={movFiltro.hasta} onChange={(e) => setMovFiltro({ ...movFiltro, hasta: e.target.value })} /></div>
            <button className="btn" onClick={cargarMovimientos}>Filtrar</button>
          </div>
          {!movs.length ? <div className="empty">No se encontraron movimientos con estos filtros.</div> : (
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr><th>ID</th><th>Fecha</th><th>Bodega</th><th>Producto</th><th>Tipo</th><th>Delta</th><th>Saldo</th><th>Motivo / Ref</th></tr>
                </thead>
                <tbody>
                  {movs.map((m) => (
                    <tr key={m.id}>
                      <td>{m.id}</td>
                      <td>{m.fecha}</td>
                      <td>{bodMap[m.bodega_id] || `#${m.bodega_id}`}</td>
                      <td>{prodMap[m.producto_id]?.sku || m.producto_id.slice(0, 8)}</td>
                      <td><span className="badge">{m.tipo_movimiento}</span></td>
                      <td style={{ color: m.cantidad_delta >= 0 ? '#16a34a' : '#dc2626', fontWeight: 700 }}>
                        {m.cantidad_delta > 0 ? `+${m.cantidad_delta}` : m.cantidad_delta}
                      </td>
                      <td><strong>{m.saldo_posterior}</strong></td>
                      <td>{[m.motivo, m.referencia].filter(Boolean).join(' · ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {subtab === 'bodegas' && (
        <>
          {isAdmin && (
            <form className="card" onSubmit={crearBodega}>
              <h3>Crear Nueva Bodega</h3>
              <div className="row">
                <div className="field"><label>Nombre de la bodega</label><input value={nuevaBodega} onChange={(e) => setNuevaBodega(e.target.value)} required /></div>
                <button className="btn" type="submit">Crear bodega</button>
              </div>
            </form>
          )}
          <div className="card">
            <h3>Bodegas Registradas</h3>
            <table>
              <thead>
                <tr><th>ID</th><th>Nombre</th>{isAdmin && <th>Acciones</th>}</tr>
              </thead>
              <tbody>
                {bodegas.map((b) => (
                  <tr key={b.id}>
                    <td>#{b.id}</td>
                    <td>
                      {editBodegaId === b.id ? (
                        <input value={editBodegaNombre} onChange={(e) => setEditBodegaNombre(e.target.value)} />
                      ) : <strong>{b.nombre}</strong>}
                    </td>
                    {isAdmin && (
                      <td>
                        <div className="actions">
                          {editBodegaId === b.id ? (
                            <>
                              <button className="btn btn-success btn-sm" onClick={() => renombrarBodega(b.id)}>Guardar</button>
                              <button className="btn btn-secondary btn-sm" onClick={() => setEditBodegaId(null)}>Cancelar</button>
                            </>
                          ) : (
                            <>
                              <button className="btn btn-secondary btn-sm" onClick={() => { setEditBodegaId(b.id); setEditBodegaNombre(b.nombre); }}>Renombrar</button>
                              <button className="btn btn-danger btn-sm" onClick={() => eliminarBodega(b.id)}>Eliminar</button>
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
