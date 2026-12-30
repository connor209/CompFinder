import Link from "next/link";
import { publishedSums } from "../sets/cached-sets";
import { MarketTabs } from "../market/parts";
import { Note, PageHead } from "../Brand";
import { CardArt } from "../ui";
import { BOARD_SALES, BOARD_VIEWS, EXAMPLE_FEE, boardView, gradingBoard } from "@/lib/grading";
import { feeWords } from "@/lib/verdict";
import { cardPath, longDate, money } from "@/lib/market/format";

/**
 * Where a slab has sold for most over a raw copy, after costs.
 *
 * Read off the list the morning job writes from the graded sales we keep, so it never costs a SoldComps request. On demand rather than prerendered for
 * the reason /sets is: the build must not need a database.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const TITLE = "Pokémon cards worth grading: raw against graded prices";
const ABOUT = "Where graded Pokémon cards have sold on eBay UK for most over a raw copy, after eBay fees and the cost of grading, with how many sales each figure rests on.";

async function board(view) {
  try { return gradingBoard(await publishedSums(), view); } catch (err) {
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

const a = (label) => (/^ACE/.test(label) ? "an" : "a");
const against = (r) => `${/^ACE/.test(r.label) ? "An" : "A"} ${r.label} leaves you ${r.diff > 0 ? `${money(r.diff)} better off` : `${money(-r.diff)} worse off`} (${r.count} sales)`;

/** The line under the two prices: what a grade lower does, or on the list about lower grades, what the top one does. */
const other = (r) => (r.at !== r.top ? against(r.top) : r.next ? against(r.next) : "Too few sales of anything lower to say");

export default async function GradingPage({ searchParams }) {
  const view = boardView((await searchParams)?.view), b = await board(view.key);
  return (
    <main>
      <PageHead title="Worth grading?" info={b.ready && (
        <>
          <span>What a slab has sold for, less eBay&rsquo;s cut and £{EXAMPLE_FEE.pence / 100} for grading, against selling the same card raw. Postage isn&rsquo;t taken off.</span>
          <span>£{EXAMPLE_FEE.pence / 100} is {EXAMPLE_FEE.who}&rsquo;s {EXAMPLE_FEE.service} price on {longDate(EXAMPLE_FEE.asOf)} and only an example. eBay&rsquo;s cut is a business seller&rsquo;s {feeWords()}. Tap a card to put in your own costs. Its page can count overseas sales too, so its figures may differ.</span>
          <span>UK sellers only, on both sides, over 90 days. From {b.compared} cards with enough raw and graded sales, looked up {b.from === b.to ? `on ${longDate(b.to)}` : `between ${longDate(b.from)} and ${longDate(b.to)}`}. A grade needs {BOARD_SALES} sales to be here.{b.behind > 0 && ` ${b.behind} came out behind even at the top grade.`}</span>
        </>)}>
        {b.ready ? "How much better off you’d be than selling it raw, if it comes back at that grade. Nobody can tell you the odds of that."
          : "Raw prices against graded ones, after costs."}
      </PageHead>
      <div className="sheet"><div className="screen">
        <MarketTabs on="/grading" />
        {!b.ready ? (
          <Note>There aren&rsquo;t enough cards with both raw and graded sales to make a list right now. Every card page still answers it for that card, so <Link className="link" href="/">look one up</Link>.</Note>
        ) : (
          <>
            <nav className="seg" aria-label="Which cards">
              {BOARD_VIEWS.map((v, i) => <Link key={v.key} href={i ? `/grading?view=${v.key}` : "/grading"} rel={i ? "nofollow" : undefined} aria-current={v.key === view.key ? "page" : undefined}>{v.label}</Link>)}
            </nav>
            <p className="micro">{b.found > b.rows.length ? `Top ${b.rows.length} of ${b.found} cards.` : `${b.found} ${b.found === 1 ? "card" : "cards"}.`} Raw prices mostly cover every condition, and on older cards that means a lot of worn copies. One good enough to grade sells for more raw, so the real gap is smaller.</p>
            <section className="panel board">
              {b.rows.map((r, i) => (
                <Link className="mover" prefetch={false} href={cardPath(r.q)} key={r.id}>
                  <span className="rank">{i + 1}</span>
                  <CardArt src={r.image} alt={r.name} className="xs" />
                  <span className="who">
                    <b>{r.name}</b>
                    <span>{[r.number, r.set].filter(Boolean).join(" · ")}</span>
                    <span>{money(r.rawPence)} raw{r.nm ? ", near mint" : ""} ({r.rawCount} sales), {money(r.at.pence)} as {a(r.at.label)} {r.at.label} ({r.at.count} sales)</span>
                    <span>{other(r)}</span>
                  </span>
                  <span className="fig">
                    <b className="big">{money(r.at.diff)}</b>
                    <span>as {a(r.at.label)} {r.at.label}</span>
                  </span>
                </Link>
              ))}
            </section>
          </>
        )}
      </div></div>
    </main>
  );
}
