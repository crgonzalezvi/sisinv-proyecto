import React from 'react';

// Gráficos sin dependencias externas: barras con CSS y una dona con SVG.
const COLORES = ['#2563eb', '#16a34a', '#f59e0b', '#7c3aed', '#0891b2', '#db2777', '#65a30d', '#ea580c'];

export function BarrasHorizontales({ datos, formato = (v) => v, vacio = 'Sin datos todavía.' }) {
  if (!datos.length) return <div className="empty">{vacio}</div>;
  const max = Math.max(...datos.map((d) => d.valor), 1);
  return (
    <div className="chart-bars">
      {datos.map((d, i) => (
        <div className="chart-row" key={d.clave ?? i}>
          <div className="chart-label" title={d.etiqueta}>{d.etiqueta}</div>
          <div className="chart-track">
            <div className="chart-fill" style={{ width: `${(d.valor / max) * 100}%`, background: d.color || COLORES[i % COLORES.length] }} />
          </div>
          <div className="chart-value">{formato(d.valor)}</div>
        </div>
      ))}
    </div>
  );
}

/** Dos barras por fila: lo que hay y lo mínimo que debería haber. */
export function StockVsMinimo({ items, vacio = 'Ningún producto bajo su mínimo.' }) {
  if (!items.length) return <div className="empty">{vacio}</div>;
  const max = Math.max(...items.flatMap((d) => [d.stock, d.minimo]), 1);
  return (
    <div className="chart-bars">
      {items.map((d, i) => (
        <div className="chart-row chart-row-doble" key={i}>
          <div className="chart-label" title={d.etiqueta}>{d.etiqueta}</div>
          <div className="chart-track-doble">
            <div className="chart-track"><div className="chart-fill" style={{ width: `${(d.stock / max) * 100}%`, background: '#dc2626' }} /></div>
            <div className="chart-track"><div className="chart-fill" style={{ width: `${(d.minimo / max) * 100}%`, background: '#94a3b8' }} /></div>
          </div>
          <div className="chart-value">{d.stock} / {d.minimo}</div>
        </div>
      ))}
      <div className="chart-leyenda">
        <span><i style={{ background: '#dc2626' }} /> Stock actual</span>
        <span><i style={{ background: '#94a3b8' }} /> Stock mínimo</span>
      </div>
    </div>
  );
}

export function Dona({ datos, formato = (v) => v, vacio = 'Sin datos todavía.' }) {
  const total = datos.reduce((s, d) => s + d.valor, 0);
  if (!total) return <div className="empty">{vacio}</div>;
  const radio = 42;
  const circunferencia = 2 * Math.PI * radio;
  let acumulado = 0;
  return (
    <div className="chart-dona">
      <svg viewBox="0 0 120 120" width="150" height="150" role="img" aria-label="Distribución del valor">
        <g transform="rotate(-90 60 60)">
          {datos.map((d, i) => {
            const largo = (d.valor / total) * circunferencia;
            const segmento = (
              <circle
                key={i} cx="60" cy="60" r={radio} fill="none" strokeWidth="18"
                stroke={COLORES[i % COLORES.length]}
                strokeDasharray={`${largo} ${circunferencia - largo}`} strokeDashoffset={-acumulado}
              />
            );
            acumulado += largo;
            return segmento;
          })}
        </g>
      </svg>
      <ul className="chart-leyenda-lista">
        {datos.map((d, i) => (
          <li key={i}>
            <i style={{ background: COLORES[i % COLORES.length] }} />
            <span>{d.etiqueta}</span>
            <strong>{formato(d.valor)}</strong>
            <em>{Math.round((d.valor / total) * 100)}%</em>
          </li>
        ))}
      </ul>
    </div>
  );
}
