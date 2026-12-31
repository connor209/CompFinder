"use client";

import { useEffect, useId, useRef, useState } from "react";
import { areaPath, smoothPath } from "@/lib/smooth";

const DAY = 86400000;
const short = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const pct = (v) => { const n = Math.round((v - 100) * 10) / 10; return n === 0 ? "0%" : `${n > 0 ? "+" : "−"}${Math.abs(n)}%`; };

/** Every line on its own, whichever way it went: a red chart beside "+10% in 30 days" says two things. The arrows say which way. */
export const LINE = "var(--up)";

/**
 * One or more smooth lines over dates, with a crosshair that reads every line at once.
 * `series` [{ label, color, dash, points: [{ date, value }] }], `format` "gbp" | "index" | "move" (100 is where it started, shown as a percentage).
 * One line on its own is filled underneath and always the same green. The dashed lines are the highest and lowest it has been.
 * `base` { value, label } is a level to measure against, like what you paid.
 * One series needs no legend; two or more get one, with the latest value beside
 * each name so the colour is never the only way to tell them apart.
 */
export default function LineChart({ series, format = "gbp", height = 220, label, base }) {
  const box = useRef(null), wash = useId();
  const [W, setW] = useState(720);
  const [at, setAt] = useState(null);
  const many = series.length > 1, some = new Set(series.flatMap((s) => s.points.map((p) => p.date))).size > 1;
  // Real pixels, so the words stay one size on a phone.
  useEffect(() => {
    if (!box.current) return undefined;
    const seen = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    seen.observe(box.current);
    return () => seen.disconnect();
  }, [some]);
  const fmt = (v) => (v == null ? "—" : format === "index" ? v.toFixed(1) : format === "move" ? pct(v)
    : v >= 10000 ? `£${Math.round(v / 100).toLocaleString("en-GB")}` : `£${(v / 100).toFixed(2)}`);
  const dates = [...new Set(series.flatMap((s) => s.points.map((p) => p.date)))].sort();
  if (dates.length < 2) return null;

  const H = height, L = 2, R = 9, T = 26, B = 30;
  const own = series.flatMap((s) => s.points.map((p) => p.value)), min = Math.min(...own), max = Math.max(...own);
  const lows = Math.min(min, base?.value ?? min), highs = Math.max(max, base?.value ?? max);
  // A price that has barely moved draws as one that has barely moved.
  const span = Math.max(highs - lows, highs * 0.06, 1), slack = (span - (highs - lows)) / 2;
  const lo = Math.max(0, lows - slack - span * 0.3), hi = highs + slack;
  const t0 = Date.parse(dates[0]), t1 = Date.parse(dates[dates.length - 1]);
  const x = (d) => L + ((Date.parse(d) - t0) / (t1 - t0 || DAY)) * (W - L - R);
  const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const at2d = (pts) => pts.map((p) => [x(p.date), y(p.value)]);
  const colorOf = (s) => (many ? s.color : LINE);
  // The two ends, and as many days between as there is room for.
  const n = Math.max(2, Math.min(dates.length, Math.floor(W / 130))), ticks = [...new Set(Array.from({ length: n }, (_, i) => new Date(t0 + ((t1 - t0) * i) / (n - 1)).toISOString().slice(0, 10)))];
  const marks = min === max ? [max] : [max, min];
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
            {many && <svg viewBox="0 0 22 4" aria-hidden="true"><path d="M0 2h22" stroke={s.color} strokeWidth="3" strokeDasharray={s.dash} /></svg>}
            {many && s.label} <b>{fmt(valueAt(s, shown))}</b>
          </span>
        ))}
      </div>
      <svg ref={box} viewBox={`0 0 ${W} ${H}`} height={H} role="img" tabIndex={0} aria-label={label}
           onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
        <defs>{!many && <linearGradient id={wash} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={colorOf(series[0])} stopOpacity=".26" /><stop offset="1" stopColor={colorOf(series[0])} stopOpacity=".02" /></linearGradient>}</defs>
        {!many && <path d={areaPath(at2d(series[0].points), H - B)} fill={`url(#${wash})`} />}
        {marks.map((v, i) => <line key={i} x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--edge)" strokeDasharray="6 5" />)}
        {series.map((s) => <path key={s.label} d={smoothPath(at2d(s.points))} fill="none" stroke={colorOf(s)} strokeWidth="2.5" strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap="round" />)}
        {marks.map((v, i) => <text key={i} x={L} y={i ? y(v) + 18 : y(v) - 8} className="lc-axis on">{format === "index" ? Math.round(v) : fmt(v)}</text>)}
        {base && <g><line x1={L} x2={W - R} y1={y(base.value)} y2={y(base.value)} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="6 4" /><text x={W - R} y={y(base.value) - 7} textAnchor="end" className="lc-axis strong">{base.label}</text></g>}
        {at && <line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="var(--ink)" />}
        {series.map((s) => {
          const v = valueAt(s, shown);
          return v == null ? null : <circle key={s.label} cx={x(shown)} cy={y(v)} r="6" fill={colorOf(s)} stroke="#fff" strokeWidth="2" />;
        })}
        {ticks.map((d, i) => <text key={d} x={x(d)} y={H - 7} textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"} className="lc-axis">{short(d)}</text>)}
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
