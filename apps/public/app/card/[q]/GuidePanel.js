"use client";
import { useEffect, useState } from "react";
import LineChart from "../../LineChart";
import { longDate, money, pctText, tone } from "@/lib/market/format";

const SPANS = [["1M", 31], ["3M", 92], ["All", 4000]];

/**
 * The longer view: where the European guide price has been. Kept apart from
 * the sold price above it, because it is a different market and mixes every
 * condition, and because it is on screen in a second while eBay is still
 * being asked.
 */
export default function GuidePanel({ id, early = false }) {
  const [guide, setGuide] = useState(undefined);
  const [span, setSpan] = useState(92);
  useEffect(() => {
    let alive = true;
    setGuide(undefined);
    fetch(`/api/history?id=${id}`).then((r) => r.json()).then((r) => alive && setGuide(r.ok ? r.guide : null)).catch(() => alive && setGuide(null));
    return () => { alive = false; };
  }, [id]);
  if (!guide || !guide.pence) return null;
  const from = Date.parse(guide.asOf) - span * 86400000;
  const pts = guide.points.filter((p) => Date.parse(p.date) >= from).map((p) => ({ date: p.date, value: p.pence }));
  const change = pts.length > 1 ? pts[pts.length - 1].value / pts[0].value - 1 : null;
  return (
    <div className="panel pad13 guide">
      <div className="boardhead">
        <span className="section-title">{early ? "While you wait: the guide price" : "The longer view"}</span>
        {guide.points.length > 32 && <span className="seg">{SPANS.map(([l, d]) => <button key={l} type="button" aria-pressed={span === d} onClick={() => setSpan(d)}>{l}</button>)}</span>}
      </div>
      <p className="guidefig"><b>{money(guide.pence)}</b>{change != null && <span className="pct" data-tone={tone(change)}>{pctText(change)} over this chart</span>}</p>
      <LineChart height={190} label="Guide price over time" series={[{ label: "Guide price", color: "#1FA592", points: pts }]} />
      <p className="micro">Cardmarket&rsquo;s European 7-day average to {longDate(guide.asOf)}, every condition together, in pounds. It isn&rsquo;t part of the UK sold price.</p>
    </div>
  );
}
