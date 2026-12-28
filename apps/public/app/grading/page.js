import Link from "next/link";
import { cachedAllSets } from "../sets/cached-sets";
import { MarketTabs } from "../market/parts";
import { Note, PageHead } from "../Brand";
import { CardArt } from "../ui";
import { BOARD_SALES, EXAMPLE_FEE, gradingBoard } from "@/lib/grading";
import { feeWords } from "@/lib/verdict";
import { cardPath, longDate, money } from "@/lib/market/format";

/**
 * Where a slab has sold for most over a raw copy, after costs.
 *
 * Read off the same hourly pass over the cache as /sets, so it costs no second
 * read and never a SoldComps request. On demand rather than prerendered for
 * the reason /sets is: the build must not need a database.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TITLE = "Pokémon cards worth grading: raw against graded prices";
const ABOUT = "Where graded Pokémon cards have sold on eBay for most over a raw copy, after eBay fees and the cost of grading, with how many sales each figure rests on.";

async function board() {
  try { return gradingBoard(await cachedAllSets()); } catch (err) {
    console.error("/grading: could not read the published cards", err);
    return gradingBoard(null);
  }
}

/** A canonical or a noindex, never both: a list too short to be one isn't a page for the index. */
export async function generateMetadata() {
  const { ready } = await board();
  return { title: TITLE, description: ABOUT, openGraph: { title: TITLE, description: ABOUT },
    ...(ready ? { alternates: { canonical: "/grading" } } : { robots: { index: false, follow: true } }) };
}

const against = (r) => `${/^ACE/.test(r.label) ? "An" : "A"} ${r.label} leaves you ${r.diff > 0 ? `${money(r.diff)} better off` : `${money(-r.diff)} worse off`} (${r.count} sales)`;

export default async function GradingPage() {
  const b = await board();
  return (
    <main>
      <PageHead title="Worth grading?">
        {b.ready ? <>Where a slab has sold for most over a raw copy, after eBay&rsquo;s cut and £{EXAMPLE_FEE.pence / 100} for grading. Sales read {b.from === b.to ? `on ${longDate(b.to)}` : `between ${longDate(b.from)} and ${longDate(b.to)}`}.</>
          : "Raw prices against graded ones, after costs."}
      </PageHead>
      <div className="sheet"><div className="screen">
        <MarketTabs on="/grading" />
        {!b.ready ? (
          <Note>There aren&rsquo;t enough cards with both raw and graded sales to make a list right now. Every card page still answers it for that card, so <Link className="link" href="/">look one up</Link>.</Note>
        ) : (
          <>
            <p className="body listcount">
              The figure is how much better off you&rsquo;d be at that grade than selling it raw. It&rsquo;s only
              yours if the card comes back at that grade, and nobody can tell you the odds of that from sales. So look
              at the grade below it too. Most raw prices here cover every condition, and a copy good enough to grade
              would usually sell for more than that raw.
            </p>
            <section className="panel board">
              {b.rows.map((r, i) => (
                <Link className="mover" prefetch={false} href={cardPath(r.q)} key={r.id}>
                  <span className="rank">{i + 1}</span>
                  <CardArt src={r.image} alt={r.name} className="xs" />
                  <span className="who">
                    <b>{r.name}</b>
                    <span>{[r.number, r.set].filter(Boolean).join(" · ")}</span>
                    <span>{money(r.rawPence)} raw ({r.rawCount} sales), {money(r.top.pence)} as {/^ACE/.test(r.top.label) ? "an" : "a"} {r.top.label} ({r.top.count} sales)</span>
                    <span>{r.next ? against(r.next) : "Too few sales of anything lower to say"}</span>
                  </span>
                  <span className="fig">
                    <b className="big">{money(r.top.diff)}</b>
                    <span>as {/^ACE/.test(r.top.label) ? "an" : "a"} {r.top.label}</span>
                  </span>
                </Link>
              ))}
            </section>
            <p className="micro basis">
              From eBay sales over 90 days for the {b.compared} cards we follow that have enough raw and graded sales to
              compare. {b.behind > 0 && <>{b.behind} of them came out behind even at the top grade we could price, so they aren&rsquo;t here. </>}
              A grade needs {BOARD_SALES} sales to be on this list. Each one is after eBay&rsquo;s {feeWords()} and £{EXAMPLE_FEE.pence / 100} for
              grading, which is {EXAMPLE_FEE.who}&rsquo;s {EXAMPLE_FEE.service} price on {longDate(EXAMPLE_FEE.asOf)} and only an example: other companies charge their own.
              Postage isn&rsquo;t taken off. Tap a card to put in your own costs. Past prices, not advice.
            </p>
          </>
        )}
      </div></div>
    </main>
  );
}
