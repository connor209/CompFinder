import SearchField from "./SearchField";
import Splash from "./Splash";
import Link from "next/link";
import { Wordmark } from "./ui";
import { snapshot } from "./market/cached";
import { Board } from "./market/parts";
import { LANES } from "@/lib/market/facts";
import { longDate, pctText } from "@/lib/market/format";

/**
 * Screen 1 — search.
 *
 * A server component apart from the field itself, so a crawler and a
 * first-time visitor on a phone get the whole pitch as HTML without waiting on
 * JavaScript. Only the one interactive control ships as a client bundle.
 */
export const metadata = {
  title: "Last Comp — found a card, what's it worth?"
};

// Ten minutes, and it builds without a database: no snapshot means no market
// strip, never an error on the front door.
export const revalidate = 600;

// Examples to tap. No prices on them: these once carried hand-typed figures,
// and "Umbreon VMAX £412" was still up when the card was selling for £1,400.
const SEEDS = [
  { name: "Umbreon VMAX", q: "Umbreon VMAX 215 Evolving Skies" },
  { name: "Charizard ex", q: "Charizard ex 223 Obsidian Flames" },
  { name: "Magikarp", q: "Magikarp 203 Paldea Evolved" }
];

const POINTS = [
  ["Name and number is enough.", "We look the set up for you."],
  ["Junk comps thrown out.", "Graded slabs, bundles, overseas sellers, damaged cards."],
  ["You see the workings.", "Every sale we counted, and every one we didn't."],
  ["Moves you can believe.", "A price spike only makes our lists if the rest of the numbers agree."]
];

export default async function Home() {
  const s = await snapshot();
  return (
    <main className="home">
      <Splash />
      <div className="headblock search">
        <span className="wash" aria-hidden="true" />
        <span className="sheen" aria-hidden="true" />
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {/* The splash measures this and travels the mark here rather than
              fading it out, so the brand lands where it lives. */}
          {/* No "Sign in". It pointed at the business app's login — a product
              a visitor here has never heard of and has no account for — while
              the privacy page promises "no accounts here, nothing to sign up
              for". Nothing goes back until there is an offer worth making. */}
          <Wordmark href={null} id="lc-header-mark" />
        </div>
        <h1 className="hero-h">Found a card.<br />What&rsquo;s it worth?</h1>
        <p className="body" style={{ margin: "10px 0 0", maxWidth: "30ch" }}>
          Real eBay UK sold prices, and the cheapest one you could buy today.
        </p>
      </div>

      <div className="screen tight">
        <SearchField seeds={SEEDS} />

        {s && (
          <div style={{ marginTop: 22 }}>
            <Board title="Moving this week" rows={s.boards.all.week.up} limit={5} more="/market" />
            <div className="lanes">
              {Object.values(LANES).map((l) => {
                const pts = s.index[l.key]?.points;
                const pct = pts?.at(-5) ? pts.at(-1).value / pts.at(-5).value - 1 : null;
                return <Link key={l.key} className="pill" href={`/market/${l.key}`}><b>{l.label}</b><span>{pctText(pct)}</span></Link>;
              })}
              <Link className="pill" href="/market/sleepers"><b>Sleepers</b></Link>
              <Link className="pill" href="/market/artists"><b>Artists</b></Link>
            </div>
            <p className="micro" style={{ marginTop: 8 }}>European averages to {longDate(s.asOf)}; eras over four weeks. Tap a card for its UK price.</p>
          </div>
        )}

        <div className="keepers">
          <Link className="panel" href="/watchlist"><b>Watchlist</b><span>Set the price you&rsquo;d pay and see when a card gets there.</span></Link>
          <Link className="panel" href="/portfolio"><b>Portfolio</b><span>What your cards are worth in pounds. No account.</span></Link>
        </div>

        <div className="points">
          {POINTS.map(([lead, rest], i) => (
            <div className="point" key={lead}>
              <span className="n">{String(i + 1).padStart(2, "0")}</span>
              <p><b>{lead}</b> {rest}</p>
            </div>
          ))}
        </div>

        {/* The only way to BROWSE. Everything above this asks you to already
            know which card you want; 455 cards across 92 sets were reachable
            only by searching one of them first. */}
        <p className="body" style={{ marginTop: 20 }}>
          <a className="link" href="/sets">Or browse what each set is worth &rarr;</a>
        </p>

        <p className="micro foot" style={{ marginTop: 28 }}>
          Card prices from real eBay UK sold listings; market moves from Cardmarket&rsquo;s price guide. Card images from{" "}
          <a className="link" href="https://tcgdex.dev" rel="noopener noreferrer nofollow" target="_blank">TCGdex</a>.
          Not affiliated with eBay, Cardmarket, Nintendo, Creatures or The Pok&eacute;mon Company.
          {" "}Some eBay links are affiliate links &mdash; we may earn a commission at no extra cost to you, and it
          never changes the prices shown.{" "}
          <a className="link" href="/privacy">Privacy</a> &middot;{" "}
          <a className="link" href="/privacy#affiliate">Affiliate disclosure</a> &middot;{" "}
          <a className="link" href="/changelog">What&rsquo;s changed</a>.
        </p>
      </div>
    </main>
  );
}
