import Link from "next/link";
import { snapshot } from "./cached";
import { Basis, Board, IndexChart, LANE_COLOR, MarketTabs, Mover, NotYet, Pct } from "./parts";
import { LANES } from "@/lib/market/facts";
import { longDate, money } from "@/lib/market/format";

export const revalidate = 600;

export async function generateMetadata() {
  const s = await snapshot();
  const title = "Pokémon card market: what's rising and falling";
  const description = "Pokémon card prices that really moved this week, by era: vintage, mid-era and modern. Spikes the data doesn't back up are left out, and shown separately.";
  const images = s ? [{ url: `/post/${s.asOf}/movers/landscape`, width: 1200, height: 675, alt: "This week's biggest Pokémon card risers" }] : undefined;
  return { title, description, alternates: { canonical: "/market" }, ...(s ? {} : { robots: { index: false, follow: true } }), openGraph: { title, description, images }, twitter: { card: images ? "summary_large_image" : "summary", title, description, images: images?.map((i) => i.url) } };
}

export default async function MarketPage() {
  const s = await snapshot();
  if (!s) return <NotYet title="The market" />;
  const all = s.boards.all.week;
  return (
    <main className="wide"><div className="screen">
      <h1 className="hero-h" style={{ margin: 0 }}>The market</h1>
      <p className="body" style={{ marginTop: 8 }}>What moved in the week to {longDate(s.asOf)}. Only moves the numbers back up.</p>
      <MarketTabs on="/market" />

      <div className="tiles">
        {Object.values(LANES).map((l) => {
          const pts = s.index[l.key]?.points;
          const last = pts?.at(-1)?.value, month = pts?.at(-5)?.value;
          return (
            <Link className="panel tile3" href={`/market/${l.key}`} key={l.key}>
              <span className="eyebrow"><i style={{ background: LANE_COLOR[l.key] }} />{l.label} · {l.span}</span>
              <span className="figure md">{last && month ? <Pct value={last / month - 1} /> : "—"}</span>
              <span className="micro">over four weeks · {l.blurb}</span>
            </Link>
          );
        })}
      </div>

      <section className="panel pad13">
        <h2 className="section-title">The three eras, side by side</h2>
        <p className="micro">Each line starts at 100 and follows the {s.index.modern?.size || 150} dearest cards of that era at the start. Every card counts the same.</p>
        <IndexChart index={s.index} />
      </section>

      <div className="cols">
        <Board title="Risers, 7 days" rows={all.up} limit={8} more="/market/movers" />
        <Board title="Fallers, 7 days" rows={all.down} limit={8} more="/market/movers" />
      </div>

      <div className="cols">
        <Board title="Sleepers, 3 months" rows={s.sleepers} limit={6} more="/market/sleepers" empty="No card has climbed steadily enough." />
        <section className="panel board">
          <div className="boardhead"><h2 className="section-title">Sets on the move, 30 days</h2><Link className="link" href="/sets">Sets →</Link></div>
          {s.sets.filter((x) => x.month != null).slice(0, 6).map((x) => (
            <Link className="mover plain" key={x.slug} href={`/market/cards?set=${x.slug}`}>
              <span className="who"><b>{x.name}</b><span>{x.cards} cards · {money(x.totalPence)} together</span></span>
              <span className="fig"><Pct value={x.month} /><span>typical card</span></span>
            </Link>
          ))}
        </section>
      </div>

      {s.refused.length > 0 && (
        <section className="panel board" id="not-counted">
          <div className="boardhead"><h2 className="section-title">Moves we didn&rsquo;t count</h2></div>
          <p className="micro" style={{ paddingBottom: 6 }}>
            {s.counts.refused} cards over {money(s.floorPence)} look like they jumped or crashed this week. Something else in the numbers says otherwise, so they aren&rsquo;t on any board. The loudest:
          </p>
          {s.refused.slice(0, 6).map((r) => <Mover key={r.id} row={r} note={r.why} doubt />)}
        </section>
      )}
      <Basis s={s} />
    </div></main>
  );
}
