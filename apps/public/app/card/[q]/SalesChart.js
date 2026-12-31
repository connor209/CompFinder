"use client";
import { useEffect, useRef, useState } from "react";
import { dayOf, middleLine, mostPaid, splitOdd } from "@/lib/sold-stats";
import { Info } from "../../Info";
import { money } from "@/lib/market/format";

const DAY = 86400000;
const day = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** A handful of round prices inside a range. */
function gridPrices(lo, hi) {
  const raw = (hi - lo) / 5, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((n) => n * mag).find((n) => n >= raw);
  const out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
  return out;
}

/** "£215.36 and £924.70", or the range once there are more than three. */
function amounts(sales) {
  const all = sales.map((s) => s.pence).sort((a, b) => a - b).map(money);
  return all.length > 3 ? `${all[0]} to ${all.at(-1)}` : new Intl.ListFormat("en-GB").format(all);
}

/**
 * Every sale as a dot, and how many we left out each day as bars underneath.
 *
 * The grey band is what most people paid and the line is the middle of each
 * day's sales and their neighbours (lib/sold-stats.js). The bars sit on their
 * own strip rather than at a price: a £4,000 slab drawn to scale would press
 * the card's own sales flat, and one mark a sale piled 218 of them into twenty
 * identical crosses. The same sales are listed under the chart. A sale miles off
 * the rest (splitOdd) is named underneath instead of drawn, for the same reason.
 */
export default function SalesChart({ sales, leftOut = [], windowDays, any = false }) {
  const box = useRef(null);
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
  // A stray left-out sale from two months back would squeeze every dot into a
  // corner, so the chart starts just before the first sale we counted.
  const first = dots[0].t, from = first - Math.max(3 * DAY, ((now || dots[dots.length - 1].t) - first) * 0.15);
  const shown = leftOut.filter((s) => s.t >= from), early = leftOut.length - shown.length;
  const byDay = new Map();
  for (const s of shown) { const k = dayOf(s.t), b = byDay.get(k) || { t: s.t, n: 0 }; b.n++; byDay.set(k, b); }
  const bars = [...byDay.values()].sort((a, b) => a.t - b.t);
  const most = Math.max(1, ...bars.map((b) => b.n));
  const small = W < 520;
  const H = small ? 290 : 350, R = small ? 58 : 72, T = 22, strip = 42, foot = 26;
  const bottom = H - foot - strip;
  const all = [...dots, ...bars].map((s) => s.t);
  const t0 = Math.min(...all), t1 = Math.max(now || 0, ...all);
  const x = (t) => 9 + ((t - t0) / (t1 - t0 || DAY)) * (W - R - 18);
  // From every sale, so the band says what the words beside the price say.
  const paid = mostPaid(sales), line = middleLine(dots);
  const prices = [...dots.map((s) => s.pence), ...(paid ? [paid.lo, paid.hi] : [])];
  const min = Math.min(...prices), max = Math.max(...prices), pad = (max - min) * 0.1 || max * 0.1;
  const lo = Math.max(0, min - pad), hi = max + pad;
  const y = (p) => T + ((hi - p) / (hi - lo)) * (bottom - T - 8);
  const r = dots.length > 45 ? 4 : small ? 5 : 6;
  const stripY = bottom + strip;
  const tall = (n) => Math.max(3, (n / most) * (strip - 10));
  const wide = Math.max(3, Math.min(14, ((W - R - 18) / Math.max(1, (t1 - t0) / DAY)) * 0.6));

  // Prices down the side: what most people paid, then round ones that don't touch those.
  const side = paid ? [{ v: paid.hi, bold: true }, { v: paid.lo, bold: true }] : [];
  if (paid && y(paid.lo) - y(paid.hi) < 17) side.pop();
  for (const v of gridPrices(lo, hi)) if (side.every((s) => Math.abs(y(s.v) - y(v)) >= 20)) side.push({ v });

  const marks = [...dots.map((s) => ({ ...s, x: x(s.t), y: y(s.pence) })), ...bars.map((s) => ({ ...s, x: x(s.t), y: stripY - tall(s.n), out: true }))];
  const order = [...marks].sort((a, b) => a.t - b.t);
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
    const i = pick ? order.indexOf(pick) : e.key === "ArrowLeft" ? order.length : -1;
    setAt(marks.indexOf(order[Math.min(order.length - 1, Math.max(0, i + (e.key === "ArrowLeft" ? -1 : 1)))]));
  }

  const tipW = 140, tipX = pick && Math.min(W - tipW / 2 - 1, Math.max(tipW / 2 + 1, pick.x)), above = pick && pick.y > 74, tipY = pick && (above ? pick.y - 64 : pick.y + 16);

  return (
    <div className="saleschart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" tabIndex={0}
           aria-label={`${dots.length} sales over the last ${windowDays} days, from ${money(min)} to ${money(max)}${paid ? `, most between ${money(paid.lo)} and ${money(paid.hi)}` : ""}. The sales are listed below.`}
           onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
        {paid && <rect x="0" width={W - R} y={y(paid.hi)} height={y(paid.lo) - y(paid.hi)} fill="var(--band)" />}
        {side.map((s) => (
          <g key={s.v}>
            <line x1="0" x2={W - R} y1={y(s.v)} y2={y(s.v)} stroke={s.bold ? "var(--edge)" : "var(--rule)"} strokeWidth={s.bold ? 2 : 1} />
            <text x={W - R + 9} y={y(s.v) + 5} className={s.bold ? "strong" : undefined}>{money(s.v)}</text>
          </g>
        ))}
        {line && <path d={line.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${y(p.pence).toFixed(1)}`).join("")} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />}
        {dots.map((s, i) => <circle key={i} cx={x(s.t)} cy={y(s.pence)} r={at === i ? r + 2 : r} fill="var(--ink)" stroke="var(--bg)" strokeWidth="2" />)}
        <line x1="0" x2={W - R} y1={bottom} y2={bottom} stroke="var(--rule)" />
        {bars.map((b, i) => <rect key={i} x={x(b.t) - wide / 2} y={stripY - tall(b.n)} width={wide} height={tall(b.n)} fill={at === dots.length + i ? "var(--ink)" : "var(--out)"} />)}
        {bars.length > 0 && <line x1="0" x2={W - R} y1={stripY} y2={stripY} stroke="var(--rule)" />}
        {bars.length > 0 && <text x={W - R + 9} y={stripY - 2}>Left out</text>}
        <text x="0" y={H - 5}>{day(t0)}</text>
        <text x={(W - R) / 2} y={H - 5} textAnchor="middle">{day((t0 + t1) / 2)}</text>
        <text x={W - R} y={H - 5} textAnchor="end">{now ? "Today" : day(t1)}</text>
        {pick && (
          <g className="tip">
            <line x1={pick.x} x2={pick.x} y1={above ? tipY + 46 : pick.y + 8} y2={above ? pick.y - 8 : tipY} stroke="var(--ink)" />
            <rect x={tipX - tipW / 2} y={tipY} width={tipW} height="46" rx="6" fill="var(--ink)" />
            <text x={tipX} y={tipY + 19} textAnchor="middle" className="strong">{pick.out ? `${pick.n} left out` : money(pick.pence)}</text>
            <text x={tipX} y={tipY + 36} textAnchor="middle">{pick.out ? "Ended" : "Sold"} {day(pick.t)}</text>
          </g>
        )}
      </svg>
      <p className="micro">
        {odd.length > 0 && `${odd.length} unusual ${odd.length === 1 ? "sale isn’t" : "sales aren’t"} drawn: ${amounts(odd)}. `}
        {dots.length < 5 && "With this few sales, it’s a rough guide. "}
        Each dot is a sale{any && ", in any condition"} <Info about="this chart">
          {paid && <span>The grey band is what most people paid.</span>}
          {bars.length > 0 && <span>The bars are how many sales we left out each day.{early > 0 && ` ${early} older one${early === 1 ? " isn’t" : "s aren’t"} drawn.`}</span>}
          {odd.length > 0 && <span>An unusual sale still counts, and is in the list of sales.</span>}
          <span>Tap or hover a dot for its price and date.</span>
        </Info>
      </p>
    </div>
  );
}
