"use client";
import { useState } from "react";
import Link from "next/link";
import { CardArt } from "./ui";
import { cardPath, money, pctText } from "@/lib/market/format";

const at = (p) => ({ "--x": p.x.toFixed(4), "--y": p.y.toFixed(4), "--r": `${p.tilt.toFixed(1)}deg` });

/** The chart where the cards are the points. `lanes` is [{ key, label, plot }], placed by lib/market/plot.js. */
export default function CardChart({ lanes, children }) {
  const [on, setOn] = useState(lanes[0].key);
  const { plot } = lanes.find((l) => l.key === on);
  return (
    <>
      <div className="chart-head">
        <div>{children}</div>
        {lanes.length > 1 && <span className="seg">{lanes.map((l) => <button key={l.key} type="button" aria-pressed={on === l.key} onClick={() => setOn(l.key)}>{l.label}</button>)}</span>}
      </div>
      <div className="cardchart">
        <div className="cc-in">
          <span className="cc-steady" style={{ left: `calc(${plot.steady[0]} * 100%)`, right: `calc(${1 - plot.steady[1]} * 100%)` }} />
          {plot.prices.map((p) => <span className="cc-price" key={p.pence} style={{ "--y": p.y }}><b>£{(p.pence / 100).toLocaleString("en-GB")}</b></span>)}
          {plot.points.map((p) => (
            <Link key={`${on}-${p.id}`} className="cc-card" data-phone={p.phone || undefined} href={cardPath(p.q)} prefetch={false} style={at(p)}
                  aria-label={`${p.name}, ${p.set}, ${money(p.pence)}, ${pctText(p.pct)} in a month`}>
              <CardArt src={p.image} alt="" />
              <b>{money(p.pence)}</b>
              <span className="cc-tip">{p.name}<br />{pctText(p.pct)}</span>
            </Link>
          ))}
          <div className="cc-axis" aria-hidden="true">
            <b style={{ "--x": 0.5 }}>Steady</b>
            {plot.ticks.map((t) => <span key={t.pct} data-phone={t.phone || undefined} style={{ "--x": t.x }}><i>{t.pct < 0 ? "Down " : "Up "}</i><em>{t.pct < 0 ? "−" : "+"}</em>{Math.round(Math.abs(t.pct) * 100)}%</span>)}
          </div>
        </div>
      </div>
    </>
  );
}
