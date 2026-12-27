import SearchField from "./SearchField";
import Splash from "./Splash";
import Link from "next/link";
import { CardArt } from "./ui";
import { MaggieBig } from "./Maggie";
import { snapshot } from "./market/cached";
import { Pct } from "./market/parts";
import { LANES } from "@/lib/market/facts";
import { cardPath, longDate, money, pctText } from "@/lib/market/format";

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
  ["A name and number will do", "We look up the set for you."],
  ["Junk left out", "Slabs, bundles, overseas sellers and damaged cards don’t count."],
  ["You get the receipt", "Every sale we counted, and what we didn’t."],
  ["Moves you can believe", "A spike only makes our lists if the rest of the numbers agree."]
];

export default async function Home() {
  const s = await snapshot();
  const week = s?.boards.all.week;
  // Three going up and one coming down, when there is one.
  const spots = week ? [...week.up.slice(0, 3), ...week.down.slice(0, 1), ...week.up.slice(3)].slice(0, 4) : [];
  return (
    <main className="home">
      <Splash />
      <section className="home-top">
        <div>
          <h1>Ooh, shiny.<br />What&rsquo;s it worth?</h1>
          <p className="lead">Tell Maggie which card you&rsquo;ve got. She&rsquo;ll check what it really sold for on eBay UK and leave out the junk.</p>
          <SearchField seeds={SEEDS} />
          <p className="hint">Not sure of the number? It&rsquo;s at the bottom of the card.</p>
        </div>
        <MaggieBig />
      </section>

      <div className="sheet top"><div className="screen">
        {spots.length > 2 && (
          <section>
            <h2 className="big">What Maggie spotted this week</h2>
            <p className="sub">Cards whose prices moved, and only when the rest of the numbers agree.</p>
            <div className="spots">
              {spots.map((r) => (
                <Link className="spot" key={r.id} href={cardPath(r.q)}>
                  <CardArt src={r.image} alt={r.name} />
                  <span className="t"><b>{r.name}</b><span>{[r.set, r.number].filter(Boolean).join(", ")}</span></span>
                  <span className="f"><b>{money(r.pence)}</b><Pct value={r.pct} /></span>
                </Link>
              ))}
            </div>
            <div className="lanes">
              <Link className="pill" href="/market"><b>The whole market</b></Link>
              {Object.values(LANES).map((l) => {
                const pts = s.index[l.key]?.points;
                const pct = pts?.at(-5) ? pts.at(-1).value / pts.at(-5).value - 1 : null;
                return <Link key={l.key} className="pill" href={`/market/${l.key}`}><b>{l.label}</b><span>{pctText(pct)}</span></Link>;
              })}
              <Link className="pill" href="/market/sleepers"><b>Sleepers</b></Link>
              <Link className="pill" href="/market/artists"><b>Artists</b></Link>
            </div>
            <p className="micro" style={{ marginTop: 12 }}>These are European averages to {longDate(s.asOf)}, and the eras are over four weeks. Tap a card for its UK price.</p>
          </section>
        )}
        <div className="points" style={spots.length > 2 ? undefined : { marginTop: 0 }}>
          {POINTS.map(([lead, rest]) => <div className="point" key={lead}><b>{lead}</b><p>{rest}</p></div>)}
        </div>
      </div></div>

      <section className="nest"><div>
        <div>
          <h2>Build your own nest</h2>
          <p>Add the cards you own and see what they come to. It stays on your phone and there&rsquo;s no account to make.</p>
        </div>
        <Link className="btn" href="/collection">Start my collection</Link>
      </div></section>

      <footer className="foot"><div>
        {/* The only way to BROWSE: everything above asks you to know the card. */}
        <p className="body" style={{ marginBottom: 14 }}>
          Just looking? <a className="link" href="/sets">See what each set is worth</a>, or keep a <Link className="link" href="/wishlist">wishlist</Link> with the price you&rsquo;d pay.
        </p>
        <p className="micro">
          Card prices come from real eBay UK sold listings, and market moves from Cardmarket&rsquo;s price guide. Card images from{" "}
          <a className="link" href="https://tcgdex.dev" rel="noopener noreferrer nofollow" target="_blank">TCGdex</a>.
          Not affiliated with eBay, Cardmarket, Nintendo, Creatures or The Pok&eacute;mon Company.
          {" "}Some eBay links are affiliate links: we may earn a commission at no extra cost to you, and it
          never changes the prices shown.{" "}
          <a className="link" href="/privacy">Privacy</a> &middot;{" "}
          <a className="link" href="/privacy#affiliate">Affiliate disclosure</a> &middot;{" "}
          <a className="link" href="/changelog">What&rsquo;s changed</a>
        </p>
      </div></footer>
    </main>
  );
}
