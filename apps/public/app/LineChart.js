"use client";

import { useRef, useState } from "react";

const DAY = 86400000;
const short = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/**
 * One or more lines over dates, with a crosshair that reads every line at once.
 * `series` [{ label, color, dash, points: [{ date, value }] }], `format` "gbp" | "index".
 * `base` { value, label } is a level to measure against, like what you paid.
 * One series needs no legend; two or more get one, with the latest value beside
 * each name so the colour is never the only way to tell them apart.
 */
export default function LineChart({ series, format = "gbp", height = 220, label, base }) {
  const box = useRef(null);
  const [at, setAt] = useState(null);
  const fmt = (v) => (v == null ? "—" : format === "index" ? v.toFixed(1)
    : v >= 10000 ? `£${Math.round(v / 100).toLocaleString("en-GB")}` : `£${(v / 100).toFixed(2)}`);
  const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort();
  if (dates.length < 2) return null;

  const W = 720, H = height, L = 84, R = 14, T = 12, B = 26;
  const vals = [...series.flatMap((s) => s.points.map((p) => p.value)), ...(base ? [base.value] : [])];
  const min = Math.min(...vals), max = Math.max(...vals);
  const pad = (max - min) * 0.12 || max * 0.05 || 1;
  const lo = Math.max(0, min - pad), hi = max + pad;
  const t0 = Date.parse(dates[0]), t1 = Date.parse(dates[dates.length - 1]);
  const x = (d) => L + ((Date.parse(d) - t0) / (t1 - t0 || DAY)) * (W - L - R);
  const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const path = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)} ${y(p.value).toFixed(1)}`).join("");
  const grid = [0.12, 0.5, 0.88].map((f) => lo + (hi - lo) * f);
  const valueAt = (s, d) => s.points.find((p) => p.date === d)?.value;

  function move(e) {
    const r = box.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setAt(dates.reduce((a, d) => (Math.abs(x(d) - px) < Math.abs(x(a) - px) ? d : a), dates[0]));
  }
  function key(e) {
    const i = at ? dates.indexOf(at) : dates.length - 1;
    if (e.key === "ArrowLeft") { e.preventDefault(); setAt(dates[Math.max(0, i - 1)]); }
    if (e.key === "ArrowRight") { e.preventDefault(); setAt(dates[Math.min(dates.length - 1, i + 1)]); }
  }
  const shown = at || dates[dates.length - 1];

  return (
    <div className="linechart">
      <div className="lc-read" aria-live="polite">
        <span className="lc-date">{short(shown)}</span>
        {series.map((s) => (
          <span className="lc-key" key={s.label}>
            {series.length > 1 && <svg viewBox="0 0 22 4" aria-hidden="true"><path d="M0 2h22" stroke={s.color} strokeWidth="3" strokeDasharray={s.dash} /></svg>}
            {series.length > 1 && s.label} <b>{fmt(valueAt(s, shown))}</b>
          </span>
        ))}
      </div>
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} role="img" tabIndex={0} aria-label={label}
           onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
        {grid.map((g) => (
          <g key={g}>
            <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="var(--rule)" />
            <text x={L - 9} y={y(g) + 4} textAnchor="end" className="lc-axis">{format === "index" ? Math.round(g) : fmt(Math.round(g))}</text>
          </g>
        ))}
        {series.map((s) => <path key={s.label} d={path(s.points)} fill="none" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dash} strokeLinejoin="round" />)}
        {base && <g><line x1={L} x2={W - R} y1={y(base.value)} y2={y(base.value)} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="6 4" /><text x={W - R} y={y(base.value) - 7} textAnchor="end" className="lc-axis strong">{base.label}</text></g>}
        {at && <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="var(--ink)" />}
        {series.map((s) => {
          const v = valueAt(s, shown);
          return v == null ? null : <circle key={s.label} cx={x(shown)} cy={y(v)} r="6" fill={s.color} stroke="#fff" strokeWidth="2" />;
        })}
        <text x={L} y={H - 7} className="lc-axis">{short(dates[0])}</text>
        <text x={W - R} y={H - 7} textAnchor="end" className="lc-axis">{short(dates[dates.length - 1])}</text>
      </svg>
      <details className="lc-table">
        <summary>Show the numbers</summary>
        <div className="scroller"><table>
          <thead><tr><th>Date</th>{series.map((s) => <th key={s.label}>{s.label}</th>)}</tr></thead>
          <tbody>{[...dates].reverse().map((d) => (
            <tr key={d}><td>{short(d)}</td>{series.map((s) => <td key={s.label}>{fmt(valueAt(s, d))}</td>)}</tr>
          ))}</tbody>
        </table></div>
      </details>
    </div>
  );
}
