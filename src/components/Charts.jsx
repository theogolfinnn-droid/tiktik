import { useState } from 'react';

export function KpiCard({ label, value, sub, tone }) {
  return (
    <div className={`kpi ${tone || ''}`}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
      {sub && <span className="kpi-sub">{sub}</span>}
    </div>
  );
}

export function HBars({ rows, empty = 'No data for this period' }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length || rows.every((r) => !r.value)) return <p className="chart-empty">{empty}</p>;
  return (
    <ul className="hbars">
      {rows.map((r) => (
        <li key={r.key} title={`${r.label}: ${r.value}`}>
          <span className="hbar-label">
            {r.icon && <span className="hbar-icon">{r.icon}</span>}
            {r.label}
          </span>
          <span className="hbar-track">
            <span className="hbar-fill" style={{ display: r.value ? 'block' : 'none', width: `${(r.value / max) * 100}%`, background: r.color || 'var(--accent)' }} />
          </span>
          <span className="hbar-value">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

export function ColumnChart({ buckets, color = 'var(--accent)', unit = '' }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...buckets.map((b) => b.count));
  if (!buckets.length || buckets.every((b) => !b.count)) return <p className="chart-empty">No data for this period</p>;
  const W = 320;
  const H = 140;
  const pad = { t: 18, b: 22, l: 4, r: 4 };
  const bw = (W - pad.l - pad.r) / buckets.length;
  const barW = Math.max(4, Math.min(28, bw - 4));
  const labelEvery = Math.ceil(buckets.length / 6);
  return (
    <div className="columns">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={buckets.map((b) => `${b.label}: ${b.count}`).join(', ')}>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} className="axis" />
        {buckets.map((b, i) => {
          const h = ((H - pad.t - pad.b) * b.count) / max;
          const x = pad.l + i * bw + (bw - barW) / 2;
          const y = H - pad.b - h;
          const r = Math.min(4, barW / 2, h);
          const isHover = hover === i;
          return (
            <g key={b.key} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(isHover ? null : i)}>
              <rect x={pad.l + i * bw} y={pad.t - 14} width={bw} height={H - pad.t - pad.b + 14} fill="transparent" />
              {b.count > 0 && (
                <path
                  d={`M${x},${H - pad.b} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${H - pad.b} Z`}
                  fill={color}
                  opacity={hover == null || isHover ? 1 : 0.45}
                />
              )}
              {(isHover || (hover == null && b.count === max)) && b.count > 0 && (
                <text x={x + barW / 2} y={y - 4} textAnchor="middle" className="col-value">
                  {b.count}
                </text>
              )}
              {i % labelEvery === 0 && (
                <text x={x + barW / 2} y={H - 6} textAnchor="middle" className="col-label">
                  {b.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="chart-caption">{hover != null ? `${buckets[hover].label}: ${buckets[hover].count}${unit}` : 'Tap a bar for its value'}</p>
    </div>
  );
}

export function Ring({ value, label }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const v = value ?? 0;
  return (
    <div className="ring">
      <svg viewBox="0 0 84 84" width="84" height="84" role="img" aria-label={`${label}: ${value == null ? 'no data' : `${v}%`}`}>
        <circle cx="42" cy="42" r={r} className="ring-track" />
        {v > 0 && <circle cx="42" cy="42" r={r} className="ring-fill" strokeDasharray={`${(c * v) / 100} ${c}`} transform="rotate(-90 42 42)" />}
        <text x="42" y="47" textAnchor="middle" className="ring-text">
          {value == null ? '—' : `${v}%`}
        </text>
      </svg>
      <span>{label}</span>
    </div>
  );
}

export function Compare({ rows, members }) {
  return (
    <div className="compare">
      <div className="compare-legend">
        {members.map((m) => (
          <span key={m.uid}>
            <i style={{ background: m.color }} />
            {m.name}
          </span>
        ))}
      </div>
      {rows.map((r) => {
        const total = r.values.reduce((a, b) => a + b, 0);
        return (
          <div key={r.label} className="compare-row" title={`${r.label}: ${members.map((m, i) => `${m.name} ${r.values[i]}`).join(', ')}`}>
            <div className="compare-head">
              <span>{r.label}</span>
              <span className="compare-nums">{r.values.join(' · ')}</span>
            </div>
            <div className="compare-bar">
              {total === 0 ? (
                <span className="compare-empty" />
              ) : (
                r.values.map((v, i) => (v ? <span key={i} style={{ flex: v, background: members[i].color }} /> : null))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
