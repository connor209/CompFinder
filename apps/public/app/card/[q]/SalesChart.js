"use client";
import { useEffect, useId, useRef, useState } from "react";
import { middleLine, mostPaid, splitOdd } from "@/lib/sold-stats";
import { areaPath, smoothPath } from "@/lib/smooth";
import { LINE } from "../../LineChart";
import { Info } from "../../Info";
import { money } from "@/lib/market/format";

const DAY = 86400000;
const day = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** "£215.36 and £924.70", or the range once there are more than three. */
function amounts(sales) {
  const all = sales.map((s) => s.pence).sort((a, b) => a - b).map(money);
  return all.length > 3 ? `${all[0]} to ${all.at(-1)}` : new Intl.ListFormat("en-GB").format(all);
}

/**
 * What it has been selling for: one smooth line, filled underneath, with every
 * sale we counted as a small dot around it.
 *
 * The line is the middle of each day's sales and their neighbours and the two
 * dashed lines are what most people paid (lib/sold-stats.js). Sales we left out
 * aren't drawn: they are listed under the chart with why. A sale miles off the
 * rest (splitOdd) is named underneath instead, because drawn to scale it would
 * press the others flat.
 */
export default function SalesChart({ sales, windowDays, any = false }) {
  const box = useRef(null), wash = useId();
  const [W, setW] = useState(780);
  const [now, setNow] = useState(null);
  const [at, setAt] = useState(null);
  // Real pixels, so the words stay the same size on a phone. "Today" waits for
  // the browser too: this page can be served from a copy made yesterday.
  useEffect(() => {
    setNow(Date.now());
    const seen = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    if (box.current) seen.observe(box.current);
    return () => seen.disconnect();
  }, [sales.length]);

  const { drawn: dots, odd } = splitOdd(sales);
  if (dots.length < 2) return null;
  const small = W < 520, H = small ? 260 : 320, L = 5, R = 9, T = 28, bottom = H - 30;
  const t0 = dots[0].t, t1 = Math.max(now || 0, dots.at(-1).t);
  const x = (t) => L + ((t - t0) / (t1 - t0 || DAY)) * (W - L - R);
  // From every sale, so the dashed lines say what the words beside the price say.
  const paid = mostPaid(sales), line = middleLine(dots);
  const prices = [...dots.map((s) => s.pence), ...(paid ? [paid.lo, paid.hi] : [])];
  const min = Math.min(...prices), max = Math.max(...prices), span = Math.max(max - min, max * 0.06, 1), slack = (span - (max - min)) / 2;
  const lo = Math.max(0, min - slack - span * 0.18), hi = max + slack;
  const y = (p) => T + ((hi - p) / (hi - lo)) * (bottom - T);
  const curve = (line || []).map((p) => [x(p.t), y(p.pence)]), color = line ? LINE : "var(--ink)";
  const marks = dots.map((s) => ({ ...s, x: x(s.t), y: y(s.pence) }));
  // What most people paid, or the top and bottom when there are too few sales to say.
  const levels = paid && y(paid.lo) - y(paid.hi) > 4 ? [paid.hi, paid.lo] : max > min ? [max, min] : [max];
  const ticks = Array.from({ length: small ? 3 : 5 }, (_, i, a = small ? 3 : 5) => t0 + ((t1 - t0) * i) / (a - 1));
  const pick = at == null ? null : marks[at];

  function move(e) {
    const b = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - b.left, py = e.clientY - b.top;
    let best = null, d = 40 ** 2;
    marks.forEach((m, i) => { const q = (m.x - px) ** 2 + (m.y - py) ** 2; if (q < d) { d = q; best = i; } });
    setAt(best);
  }
  function key(e) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const i = at ?? (e.key === "ArrowLeft" ? marks.length : -1);
    setAt(Math.min(marks.length - 1, Math.max(0, i + (e.key === "ArrowLeft" ? -1 : 1))));
  }

  const tipW = 140, tipX = pick && Math.min(W - tipW / 2 - 1, Math.max(tipW / 2 + 1, pick.x)), above = pick && pick.y > 74, tipY = pick && (above ? pick.y - 64 : pick.y + 16);

  return (
    <div className="saleschart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" tabIndex={0}
           aria-label={`${dots.length} sales over the last ${windowDays} days, from ${money(min)} to ${money(max)}${paid ? `, most between ${money(paid.lo)} and ${money(paid.hi)}` : ""}. The sales are listed below.`}
           onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
        <defs><linearGradient id={wash} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".26" /><stop offset="1" stopColor={color} stopOpacity=".02" /></linearGradient></defs>
        {curve.length > 1 && <path d={areaPath(curve, bottom)} fill={`url(#${wash})`} />}
        {levels.map((v, i) => <line key={i} x1="0" x2={W} y1={y(v)} y2={y(v)} stroke="var(--edge)" strokeDasharray="6 5" />)}
        {marks.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={at === i ? 6 : curve.length > 1 ? 3.5 : 5} fill={at === i ? "var(--ink)" : color} opacity={at === i || curve.length < 2 ? 1 : 0.42} stroke="var(--bg)" strokeWidth={at === i ? 2 : 0} />)}
        {curve.length > 1 && <path d={smoothPath(curve)} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {levels.map((v, i) => <text key={i} x="0" y={i ? y(v) + 18 : y(v) - 8} className="on">{money(v)}</text>)}
        {ticks.map((t, i) => <text key={i} x={i === ticks.length - 1 ? W : x(t)} y={H - 7} textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}>{i === ticks.length - 1 && now ? "Today" : day(t)}</text>)}
        {pick && (
          <g className="tip">
            <line x1={pick.x} x2={pick.x} y1={above ? tipY + 46 : pick.y + 8} y2={above ? pick.y - 8 : tipY} stroke="var(--ink)" />
            <rect x={tipX - tipW / 2} y={tipY} width={tipW} height="46" rx="6" fill="var(--ink)" />
            <text x={tipX} y={tipY + 19} textAnchor="middle" className="strong">{money(pick.pence)}</text>
            <text x={tipX} y={tipY + 36} textAnchor="middle">Sold {day(pick.t)}</text>
          </g>
        )}
      </svg>
      <p className="micro">
        {odd.length > 0 && `${odd.length} unusual ${odd.length === 1 ? "sale isn’t" : "sales aren’t"} drawn: ${amounts(odd)}. `}
        {dots.length < 5 && "With this few sales, it’s a rough guide. "}
        Each dot is a sale{any && ", in any condition"} <Info about="this chart">
          {curve.length > 1 && <span>The line is the middle of the sales around each day.</span>}
          {paid && <span>Most people paid between the two dashed lines.</span>}
          {odd.length > 0 && <span>An unusual sale still counts, and is in the list of sales.</span>}
          <span>Tap or hover a dot for its price and date.</span>
        </Info>
      </p>
    </div>
  );
}
