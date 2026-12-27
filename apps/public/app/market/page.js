import Link from "next/link";
import { snapshot } from "./cached";
import { Basis, Board, IndexChart, MarketTabs, Mover, NotYet, Pct } from "./parts";
import { LANES } from "@/lib/market/facts";
import { fourWeeks } from "@/lib/market/signals";
import { longDate, money } from "@/lib/market/format";
import { PageHead } from "../Brand";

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
    <main>
      <PageHead title="The market">What moved in the week to {longDate(s.asOf)}. Only moves the numbers back up.</PageHead>
      <div className="sheet"><div className="screen">
      <MarketTabs on="/market" />

      <div className="tiles era">
        {Object.values(LANES).map((l) => {
          const month = fourWeeks(s.index[l.key]);
          return (
            <Link className="stat" href={`/market/${l.key}`} key={l.key}>
              <span className="eyebrow">{l.label}, {l.span}</span>
              <span className="figure md">{month != null ? <Pct value={month} /> : "—"}</span>
              <span className="micro">over four weeks. {l.blurb}</span>
            </Link>
          );
        })}
      </div>

      <section className="panel">
        <h2>The three eras, side by side</h2>
        <p className="body" style={{ marginTop: 6 }}>Each line starts at 100 and shows how a typical card worth more than about {money(Math.round(20 * s.rate) * 100)} has moved. A card only counts when the copies for sale back its price up, because one odd sale of a rare card can look like a whole market moving.</p>
        <IndexChart index={s.index} />
      </section>

      <div className="cols">
        <Board title="Risers, 7 days" rows={all.up} limit={8} more="/market/movers" />
        <Board title="Fallers, 7 days" rows={all.down} limit={8} more="/market/movers" />
      </div>

      <div className="cols">
        <Board title="Sleepers, 3 months" rows={s.sleepers} limit={6} more="/market/sleepers" empty="No card has climbed steadily enough." />
        <section className="panel board">
          <div className="boardhead"><h2>Sets on the move, 30 days</h2><Link className="link" href="/sets">All sets</Link></div>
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
          <div className="boardhead"><h2>Moves we didn&rsquo;t count</h2></div>
          <p className="micro" style={{ paddingBottom: 6 }}>
            {s.counts.refused} cards over {money(s.floorPence)} look like they jumped or crashed this week. Something else in the numbers says otherwise, so they aren&rsquo;t on any board. The loudest:
          </p>
          {s.refused.slice(0, 6).map((r) => <Mover key={r.id} row={r} note={r.why} doubt />)}
        </section>
      )}
      <Basis s={s} />
    </div></div>
    </main>
  );
}
