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
      <PageHead title="The receipts">
        {b.ready ? <>We looked at {n(b.looked)} eBay results for {n(b.cards)} cards. We counted {n(b.counted)}.</> : "What goes into a price, and what doesn’t."}
      </PageHead>
      <div className="sheet narrow"><div className="screen">
        {!b.ready ? (
          <Note>We can&rsquo;t add this up right now. Every card page still shows the sales behind its own price, so <Link className="link" href="/">look one up</Link>.</Note>
        ) : (
          <>
            <p className="body">
              Search eBay for a card and most of what comes back isn&rsquo;t that card, or isn&rsquo;t in the same state. Graded
              copies sell for a different price. Bundles hide what each card went for. So we leave those out, and tell you.
            </p>
            <h2 style={{ marginTop: 34 }}>Why {n(b.left)} didn&rsquo;t count</h2>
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
            <p className="micro basis">
              eBay results over 90 days, looked up {b.from === b.to ? `on ${longDate(b.to)}` : `between ${longDate(b.from)} and ${longDate(b.to)}`}. This
              covers the {n(b.cards)} cards we have sales for out of the ones we picked to follow, not every card on the site. One sale
              can come up in the search for two cards, and it&rsquo;s counted in both. Where a card has five or more UK sales, overseas sellers are left out.
              A result left out isn&rsquo;t a bad sale. It just isn&rsquo;t a sale of that card on its own, ungraded.
            </p>
          </>
        )}
      </div></div>
    </main>
  );
}
