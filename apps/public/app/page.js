import Splash from "./Splash";
import { Info, H2 } from "./Info";
import CardChart from "./CardChart";
import WishHits from "./WishHits";
import Link from "next/link";
import { CardArt } from "./ui";
import { snapshot, soldBoards } from "./market/cached";
import { Pct } from "./market/parts";
import { LANES } from "@/lib/market/facts";
import { plotCards } from "@/lib/market/plot";
import { articlePath, listArticles } from "@/lib/articles";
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
  ["Just a name and number", "The number is at the bottom of the card. We look up the set for you."],
  ["Junk left out", "Graded, bundled, fake and damaged cards don’t count towards a price."],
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
  const month = sold?.boards.all, [article] = listArticles();
  return (
    <main className="home">
      <Splash />
      <div className="screen">
        <WishHits />
        <h1>Found a card? See what it really sells for.</h1>
        <p className="lead">Real eBay UK sold prices, with every sale behind them.</p>
        {lanes.length > 0 && (
          <CardChart lanes={lanes}>
            <H2 about="this chart" info={
              <>
                <span>Further right went up more. Higher up costs more. Tap a card for the sales behind it.</span>
                <span>Prices are eBay UK sold prices, looked up {sold.from === sold.to ? `on ${longDate(sold.to)}` : `between ${longDate(sold.from)} and ${longDate(sold.to)}`}. A move is the middle sale of the last 30 days against the 60 before, and a card needs eight UK sales each side to be here.</span>
              </>}>Where cards went this month</H2>
          </CardChart>
        )}

        {month && (
          <>
            <div className="three">
              <Movers title="Up most" rows={month.up} />
              <Movers title="Down most" rows={month.down} />
              {s?.refused.length > 0 && (
                <section>
                  <H2 about="these moves" info="Jumps in Cardmarket’s European averages this week that the rest of the numbers don’t back up.">Moves we don&rsquo;t believe</H2>
                  {s.refused.slice(0, 3).map((r) => (
                    <Link className="doubt" key={r.id} href={cardPath(r.q)}>
                      <CardArt src={r.image} alt={r.name} className="xs" />
                      <span><b>{r.name}</b> <s>{pctText(r.pct)}</s><br />{r.why}</span>
                    </Link>
                  ))}
                </section>
              )}
            </div>
            <p style={{ marginTop: 22 }}><Link className="link" href="/market">See the whole market</Link></p>
          </>
        )}

        <div className="points">
          {POINTS.map(([lead, rest]) => <div key={lead}><b>{lead}</b> <Info about={lead.toLowerCase()}>{rest}</Info></div>)}
        </div>

        {article && (
          <section className="panel">
            <h2><Link className="link" href={articlePath(article)}>{article.title}</Link></h2>
            <p className="body" style={{ marginTop: 6 }}>{article.standfirst}</p>
          </section>
        )}

        <section className="own">
          <div>
            <h2>What does your collection come to?</h2>
            <p>No account. It stays on your device.</p>
          </div>
          <Link className="btn" href="/collection">Start a collection</Link>
        </section>

        <footer className="foot">
          {/* The only way to BROWSE: the search box asks you to know the card. */}
          <p className="body">
            <span className="links"><a className="link" href="/sets">Sets</a><Link className="link" href="/pokemon">By Pokémon</Link><Link className="link" href="/sealed">Sealed</Link><Link className="link" href="/japanese">Japanese</Link><Link className="link" href="/wishlist">Wishlist</Link><Link className="link" href="/play">Higher or Lower</Link>{article && <Link className="link" href="/articles">Articles</Link>}</span>
          </p>
          <p className="micro">
            eBay pays us commission if you buy through our eBay links, which are marked as ads. It never changes a price.
            Not affiliated with eBay, Cardmarket, Nintendo, Creatures or The Pok&eacute;mon Company. Card images from{" "}
            <a className="link" href="https://tcgdex.dev" rel="noopener noreferrer nofollow" target="_blank">TCGdex</a>.{" "}
            <a className="link" href="/privacy">Privacy</a> &middot;{" "}
            <a className="link" href="/privacy#affiliate">How we make money</a> &middot;{" "}
            <a className="link" href="/receipts">The receipts</a> &middot;{" "}
            <a className="link" href="/changelog">What&rsquo;s changed</a>
          </p>
        </footer>
      </div>
    </main>
  );
}
