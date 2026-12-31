import Link from "next/link";
import { eraByKey } from "@/lib/eras";
import { longDate, pctText } from "@/lib/market/format";
import { H2 } from "./Info";
import { Pct } from "./Pct";
import LineChart from "./LineChart";

const way = (v) => (v == null || Math.abs(v) < 0.005 ? "flat" : v > 0 ? "up" : "down");

/** How sealed has moved, one bar an era either side of nothing, or one era's line when it has been picked. */
export default function SealedEras({ data, era = "", title = "Which eras are moving" }) {
  const from = data.quarter && longDate(data.quarter);
  const info = <>
    <span>English boxes, packs and tins worth about £9 or more, on Cardmarket in Europe, to {longDate(data.asOf)}. Only ones that sold in that time count.</span>
    <span>We measure it twice, on Cardmarket&rsquo;s trend price and on the cheapest one for sale, and show whichever moved less. Few boxes sell each month, so one odd sale can throw the trend a long way.</span>
    <span>An era with fewer than 20 products to go on gets no figure.</span>
  </>;
  if (era) {
    const e = data.eras.find((x) => x.key === era), label = eraByKey(era).label;
    return (
      <section className="erabox">
        <H2 about="this" info={info}>{label} sealed <em>European prices</em></H2>
        {e?.quarter == null ? <p className="says">Too few {label} products have sold lately to say which way they&rsquo;re going.</p> : (
          <>
            <p className="says">{way(e.quarter) === "flat" ? "Hasn’t moved" : <>{way(e.quarter) === "up" ? "Up" : "Down"} {pctText(Math.abs(e.quarter)).replace(/^[+−-]/, "")}</>} since {from}, going by {e.n} products.{e.month != null && <> The last 30 days: <Pct value={e.month} />.</>}</p>
            {e.points.length > 3 && <LineChart format="move" height={230} label={`${label} sealed since ${from}`} series={[{ label: `${label} sealed`, points: e.points }]} />}
          </>
        )}
      </section>
    );
  }
  const shown = data.eras.filter((e) => e.quarter != null), few = data.eras.filter((e) => e.quarter == null), most = Math.max(0.05, ...shown.map((e) => Math.abs(e.quarter)));
  if (!shown.length) return null;
  // Room for the falls only when something fell.
  const low = Math.min(0, ...shown.map((e) => e.quarter)), zero = low < 0 ? (-low / (most - low)) * 100 : 0, scale = (100 - zero) / most;
  return (
    <section className="erabox">
      <H2 about="these moves" info={info}>{title} <em>since {from}, European prices</em></H2>
      <div className="erabars">
        {shown.map((e) => {
          const w = Math.abs(e.quarter) * scale;
          return (
            <Link key={e.key} href={`/sealed?era=${e.key}`} aria-label={`${eraByKey(e.key).label}: ${pctText(e.quarter)} since ${from}${e.month != null ? `, ${pctText(e.month)} in 30 days` : ""}, ${e.n} products`}>
              <b>{eraByKey(e.key).label}</b>
              <span className="erabar" aria-hidden="true"><i data-way={way(e.quarter)} style={{ left: `${e.quarter < 0 ? zero - w : zero}%`, width: `${Math.max(w, 0.6)}%` }} /><u style={{ left: `${zero}%` }} /></span>
              <Pct value={e.quarter} />
              <span className="era30">{e.month != null ? <><Pct value={e.month} /> in 30 days</> : "too few in 30 days"}</span>
            </Link>
          );
        })}
      </div>
      {few.length > 0 && <p className="micro">Too few sales to say: {few.map((e) => eraByKey(e.key).label).join(", ")}</p>}
    </section>
  );
}
