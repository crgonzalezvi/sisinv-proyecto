import React, { useEffect, useState } from 'react';
import { apiFetch, formatMoney } from '../api';

export default function ReportesView({ bodegas, notifyErr }) {
  const [subtab, setSubtab] = useState('existencias'); // existencias | valorizacion | rotacion
  const [bodegaId, setBodegaId] = useState('');
  const [dias, setDias] = useState('30');
  const [existencias, setExistencias] = useState(null);
  const [valorizacion, setValorizacion] = useState(null);
  const [rotacion, setRotacion] = useState(null);
  const [loading, setLoading] = useState(false);

  const cargar = async () => {
    setLoading(true);
    try {
      const qsBod = bodegaId ? `?bodega_id=${bodegaId}` : '';
      const qsRot = `?dias=${dias}${bodegaId ? `&bodega_id=${bodegaId}` : ''}`;
      const [ex, val, rot] = await Promise.all([
        apiFetch(`/api/reportes/existencias${qsBod}`),
        apiFetch(`/api/reportes/valorizacion${qsBod}`),
        apiFetch(`/api/reportes/rotacion${qsRot}`),
      ]);
      setExistencias(ex);
      setValorizacion(val);
      setRotacion(rot);
    } catch (err) {
      notifyErr(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { cargar(); }, []);

  return (
    <>
      <div className="card">
        <div className="row">
          <div className="field">
            <label>Filtrar por Bodega</label>
            <select value={bodegaId} onChange={(e) => setBodegaId(e.target.value)}>
              <option value="">Todas las bodegas</option>
              {bodegas.map((b) => <option key={b.id} value={b.id}>{b.nombre}</option>)}
            </select>
          </div>
          <div className="field" style={{ maxWidth: '180px' }}>
            <label>Ventana de rotación (días)</label>
            <input type="number" min="1" max="365" value={dias} onChange={(e) => setDias(e.target.value)} />
          </div>
          <button className="btn" onClick={cargar} disabled={loading}>
            {loading ? 'Calculando...' : 'Generar reportes'}
          </button>
        </div>
      </div>

      <div className="subtabs">
        <button className={`subtab ${subtab === 'existencias' ? 'active' : ''}`} onClick={() => setSubtab('existencias')}>Existencias Actuales</button>
        <button className={`subtab ${subtab === 'valorizacion' ? 'active' : ''}`} onClick={() => setSubtab('valorizacion')}>Valorización Financiera</button>
        <button className={`subtab ${subtab === 'rotacion' ? 'active' : ''}`} onClick={() => setSubtab('rotacion')}>Rotación de Inventario</button>
      </div>

      {subtab === 'existencias' && existencias && (
        <>
          <div className="grid">
            <div className="card"><div className="stat-label">Unidades Totales</div><div className="stat-value">{existencias.resumen.unidades_totales}</div></div>
            <div className="card"><div className="stat-label">Quiebres de Stock</div><div className="stat-value" style={{ color: '#dc2626' }}>{existencias.resumen.quiebres_stock}</div></div>
            <div className="card"><div className="stat-label">Alertas Stock Bajo</div><div className="stat-value" style={{ color: '#d97706' }}>{existencias.resumen.alertas_stock_bajo}</div></div>
            <div className="card"><div className="stat-label">Valor Total</div><div className="stat-value">{formatMoney(existencias.resumen.valor_total_inventario)}</div></div>
          </div>
          <div className="card">
            <h3>Detalle de Existencias Actuales</h3>
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr><th>Bodega</th><th>SKU</th><th>Producto</th><th>Categoría</th><th>Stock</th><th>Mínimo</th><th>Valor Total</th><th>Estado</th></tr>
                </thead>
                <tbody>
                  {existencias.existencias.map((r, i) => (
                    <tr key={`${r.bodega_id}-${r.producto_id}-${i}`}>
                      <td>{r.bodega}</td>
                      <td><strong>{r.sku}</strong></td>
                      <td>{r.nombre}</td>
                      <td>{r.categoria}</td>
                      <td>{r.stock} {r.unidad_medida}</td>
                      <td>{r.stock_minimo}</td>
                      <td>{formatMoney(r.valor_total)}</td>
                      <td>
                        {r.quiebre_stock ? <span className="badge badge-err">Quiebre</span> :
                         r.alerta_stock_bajo ? <span className="badge badge-warn">Stock Bajo</span> :
                         <span className="badge badge-ok">Óptimo</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {subtab === 'valorizacion' && valorizacion && (
        <>
          <div className="grid">
            <div className="card"><div className="stat-label">Valor Inventario Total</div><div className="stat-value">{formatMoney(valorizacion.resumen.valor_inventario_total)}</div></div>
            <div className="card"><div className="stat-label">SKUs Valorizados</div><div className="stat-value">{valorizacion.resumen.skus_valorizados}</div></div>
            <div className="card"><div className="stat-label">Bodegas Activas</div><div className="stat-value">{valorizacion.resumen.bodegas_activas}</div></div>
          </div>
          <div className="card">
            <h3>Valorización por Bodega</h3>
            <table>
              <thead>
                <tr><th>Bodega</th><th>SKUs</th><th>Unidades</th><th>Valor Total</th><th>Participación</th></tr>
              </thead>
              <tbody>
                {valorizacion.por_bodega.map((b) => (
                  <tr key={b.bodega_id}>
                    <td><strong>{b.bodega}</strong></td>
                    <td>{b.skus_con_stock}</td>
                    <td>{b.unidades}</td>
                    <td>{formatMoney(b.valor_total)}</td>
                    <td><span className="badge">{b.participacion_porcentaje}%</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card">
            <h3>Valorización por Producto</h3>
            <table>
              <thead>
                <tr><th>Bodega</th><th>SKU</th><th>Producto</th><th>Stock</th><th>Precio Unit.</th><th>Valor Total</th></tr>
              </thead>
              <tbody>
                {valorizacion.detalle.map((d, i) => (
                  <tr key={`${d.bodega_id}-${d.producto_id}-${i}`}>
                    <td>{d.bodega}</td>
                    <td><strong>{d.sku}</strong></td>
                    <td>{d.nombre}</td>
                    <td>{d.stock}</td>
                    <td>{formatMoney(d.precio_unitario)}</td>
                    <td><strong>{formatMoney(d.valor_total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {subtab === 'rotacion' && rotacion && (
        <>
          <div className="grid">
            <div className="card"><div className="stat-label">Índice Promedio ({rotacion.periodo_dias}d)</div><div className="stat-value">{rotacion.resumen.indice_rotacion_promedio}</div></div>
            <div className="card"><div className="stat-label">Entradas Totales</div><div className="stat-value">{rotacion.resumen.entradas_totales}</div></div>
            <div className="card"><div className="stat-label">Salidas Totales</div><div className="stat-value">{rotacion.resumen.salidas_totales}</div></div>
            <div className="card"><div className="stat-label">Alta Rotación</div><div className="stat-value">{rotacion.resumen.productos_alta_rotacion}</div></div>
          </div>
          <div className="card">
            <h3>Rotación por Producto (Últimos {rotacion.periodo_dias} días)</h3>
            <table>
              <thead>
                <tr><th>SKU</th><th>Producto</th><th>Stock Actual</th><th>Entradas</th><th>Salidas</th><th>Traslados</th><th>Índice</th><th>Clasificación</th></tr>
              </thead>
              <tbody>
                {rotacion.productos.map((p) => (
                  <tr key={p.producto_id}>
                    <td><strong>{p.sku}</strong></td>
                    <td>{p.nombre}</td>
                    <td>{p.stock_actual}</td>
                    <td>{p.entradas}</td>
                    <td>{p.salidas}</td>
                    <td>{p.traslados}</td>
                    <td><strong>{p.indice_rotacion}</strong></td>
                    <td>
                      <span className={`badge ${
                        p.clasificacion === 'ALTA' ? 'badge-ok' :
                        p.clasificacion === 'MEDIA' ? '' :
                        p.clasificacion === 'BAJA' ? 'badge-warn' : 'badge-muted'
                      }`}>{p.clasificacion}</span>
                    </td>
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
