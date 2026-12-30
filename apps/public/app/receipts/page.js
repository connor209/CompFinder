import Link from "next/link";
import { publishedSums } from "../sets/cached-sets";
import { Note, PageHead } from "../Brand";
import { CardArt } from "../ui";
import { receiptsBoard } from "@/lib/receipts";
import { cardPath, longDate } from "@/lib/market/format";

/**
 * Every result behind the published cards, counted and left out. Rides on the
 * morning's sums, as /grading does. On demand, so the build needs no database.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const n = (x) => x.toLocaleString("en-GB"), TITLE = "The receipts: what goes into our Pokémon card prices";
const ABOUT = "How many eBay results we looked at, how many we counted and why we left the rest out, across every card we publish.";

async function board() {
  try { return receiptsBoard(await publishedSums()); } catch (err) {
    console.error("/receipts: could not read the published cards", err);
    return receiptsBoard(null);
  }
}

/** A canonical or a noindex, never both. */
export async function generateMetadata() {
  const { ready } = await board();
  return { title: TITLE, description: ABOUT, openGraph: { title: TITLE, description: ABOUT },
    ...(ready ? { alternates: { canonical: "/receipts" } } : { robots: { index: false, follow: true } }) };
}

export default async function ReceiptsPage() {
  const b = await board();
  return (
    <main>
      <PageHead title="The receipts" info={b.ready && (
        <>
          <span>Most of what eBay brings back for a card isn&rsquo;t that card, or isn&rsquo;t in the same state. A result left out isn&rsquo;t a bad sale. It just isn&rsquo;t that card on its own, ungraded.</span>
          <span>From 90 days of results, looked up {b.from === b.to ? `on ${longDate(b.to)}` : `between ${longDate(b.from)} and ${longDate(b.to)}`}, for the cards we picked to follow, not every card on the site. A sale that comes up for two cards is counted in both.</span>
          <span>Where a card has five or more UK sales, overseas sellers are left out.</span>
        </>)}>
        {b.ready ? <>We looked at {n(b.looked)} eBay results for {n(b.cards)} cards. We counted {n(b.counted)}.</> : "What goes into a price, and what doesn’t."}
      </PageHead>
      <div className="sheet narrow"><div className="screen">
        {!b.ready ? (
          <Note>We can&rsquo;t add this up right now. Every card page still shows the sales behind its own price, so <Link className="link" href="/">look one up</Link>.</Note>
        ) : (
          <>
            <h2>Why {n(b.left)} didn&rsquo;t count</h2>
            <div className="rows">
              {b.reasons.map((r) => (
                <div className="row" key={r.label}>
                  <span>{r.label}</span>
                  <span className="n">{n(r.n)}, {r.share < 0.01 ? "under 1" : Math.round(r.share * 100)}%</span>
                </div>
              ))}
            </div>
            <section className="panel board">
              <h2>The most to sort through</h2>
              {b.top.map((r, i) => (
                <Link className="mover" href={cardPath(r.q)} key={r.id}>
                  <span className="rank">{i + 1}</span>
                  <CardArt src={r.image} alt={r.name} className="xs" />
                  <span className="who"><b>{r.name}</b><span>{[r.number, r.set].filter(Boolean).join(" · ")}</span></span>
                  <span className="fig"><b>{n(r.counted)} counted</b><span>{n(r.left)} left out</span></span>
                </Link>
              ))}
            </section>
          </>
        )}
      </div></div>
    </main>
  );
}
