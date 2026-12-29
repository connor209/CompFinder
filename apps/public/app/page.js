import Splash from "./Splash";
import CardChart from "./CardChart";
import WishHits from "./WishHits";
import Link from "next/link";
import { CardArt } from "./ui";
import { snapshot, soldBoards } from "./market/cached";
import { Pct } from "./market/parts";
import { LANES } from "@/lib/market/facts";
import { plotCards } from "@/lib/market/plot";
import { cardPath, longDate, money, pctText } from "@/lib/market/format";

/**
 * The front page. The search box is in the bar above it (SiteNav.js).
 *
 * Built ahead and refreshed every ten minutes, so a crawler and a first-time
 * visitor get it as HTML. It builds without a database: no snapshot means no
 * chart, never an error on the front door.
 */
export const metadata = {
  title: "Last Comp — found a card, what's it worth?",
  alternates: { canonical: "/" },
  openGraph: { title: "Last Comp — found a card, what's it worth?", description: "Real eBay UK sold prices for Pokémon cards, with every sale shown.", url: "/", siteName: "Last Comp", type: "website",
    images: [{ url: "/share.png", width: 1200, height: 630, alt: "Found a card? See what it really sells for." }] },
  twitter: { card: "summary_large_image", images: ["/share.png"] }
};
export const revalidate = 600;

const POINTS = [
  ["A name and number will do", "The number is at the bottom of the card. We look up the set for you."],
  ["Junk left out", "Slabs, bundles, fakes and damaged cards don’t count towards a price."],
  ["Every sale on show", "See each one we counted, and each one we didn’t, with the reason."],
  ["Moves you can believe", "A spike only counts if the rest of the numbers agree with it."]
];

/** Names, prices and moves, no pictures: the chart above is the pictures. */
function Movers({ title, rows }) {
  return (
    <section>
      <h2>{title}</h2>
      {rows.slice(0, 6).map((r) => (
        <Link className="ln" key={r.id} href={cardPath(r.q)} prefetch={false}><span>{r.name}{r.number && <small> {r.number}</small>}</span><b>{money(r.pence)}</b><Pct value={r.pct} /></Link>
      ))}
    </section>
  );
}

export default async function Home() {
  const [s, sold] = await Promise.all([snapshot(), soldBoards()]);
  const lanes = sold ? [{ key: "all", label: "Everything" }, ...Object.values(LANES)]
    .map(({ key, label }) => ({ key, label, plot: plotCards(sold.boards[key]) })).filter((l) => l.plot) : [];
  const month = sold?.boards.all;
  return (
    <main className="home">
      <Splash />
      <div className="screen">
        <WishHits />
        <h1>Found a card? See what it really sells for.</h1>
        <p className="lead">Type its name and number into the box. You get the price people paid on eBay UK, and every sale behind it.</p>
        {lanes.length > 0 && (
          <CardChart lanes={lanes}>
            <h2>Where cards went this month</h2>
            <p className="lead">Further right went up more, higher up costs more. The prices are what they sell for on eBay UK. Tap a card for the sales behind it.</p>
          </CardChart>
        )}

        {month && (
          <>
            <div className="three">
              <Movers title="Up most" rows={month.up} />
              <Movers title="Down most" rows={month.down} />
              {s?.refused.length > 0 && (
                <section>
                  <h2>Moves we don&rsquo;t believe</h2>
                  {s.refused.slice(0, 3).map((r) => (
                    <Link className="doubt" key={r.id} href={cardPath(r.q)}>
                      <CardArt src={r.image} alt={r.name} className="xs" />
                      <span><b>{r.name}</b> <s>{pctText(r.pct)}</s><br />{r.why}</span>
                    </Link>
                  ))}
                </section>
              )}
            </div>
            <p className="micro" style={{ marginTop: 18 }}>
              Prices are eBay UK sold prices, last looked up {sold.from === sold.to ? `on ${longDate(sold.to)}` : `between ${longDate(sold.from)} and ${longDate(sold.to)}`}. A move is the middle sale of the last 30 days against the 60 before, and a card needs eight UK sales on each side to be here.
              {s?.refused.length > 0 && " The moves we don’t believe are in Cardmarket’s European averages for the week."}{" "}
              <Link className="link" href="/market">See the whole market</Link>
            </p>
          </>
        )}

        <div className="points">
          {POINTS.map(([lead, rest]) => <div key={lead}><b>{lead}</b><p>{rest}</p></div>)}
        </div>

        <section className="own">
          <div>
            <h2>What does your collection come to?</h2>
            <p>Add the cards you own and what you paid. It stays on your device and there&rsquo;s no account to make.</p>
          </div>
          <Link className="btn" href="/collection">Start a collection</Link>
        </section>

        <footer className="foot">
          {/* The only way to BROWSE: the search box asks you to know the card. */}
          <p className="body">
            Just looking? <a className="link" href="/sets">See what each set is worth</a>, browse <Link className="link" href="/sealed">sealed boxes</Link> or <Link className="link" href="/japanese">Japanese cards</Link>, look up <Link className="link" href="/pokemon">every card of one Pokémon</Link>, or keep a <Link className="link" href="/wishlist">wishlist</Link> with the price you&rsquo;d pay. Think you know your prices? <Link className="link" href="/play">Play today&rsquo;s Higher or Lower</Link>.
          </p>
          <p className="micro">
            Card prices come from real eBay UK sold listings, and market moves from Cardmarket&rsquo;s price guide. Card images from{" "}
            <a className="link" href="https://tcgdex.dev" rel="noopener noreferrer nofollow" target="_blank">TCGdex</a>.
            Not affiliated with eBay, Cardmarket, Nintendo, Creatures or The Pok&eacute;mon Company.
            {" "}eBay pays us commission if you buy through our eBay links, which are marked as ads. It costs you nothing
            extra and never changes the prices shown.{" "}
            <a className="link" href="/privacy">Privacy</a> &middot;{" "}
            <a className="link" href="/privacy#affiliate">How we make money</a> &middot;{" "}
            <a className="link" href="/receipts">The receipts</a>
            <a className="link" href="/changelog">What&rsquo;s changed</a>
          </p>
        </footer>
      </div>
    </main>
  );
}
