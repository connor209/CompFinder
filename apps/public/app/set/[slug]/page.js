import { notFound } from "next/navigation";
import { everyCard, setView } from "./view";
import EveryCard from "./EveryCard";
import { Upcoming } from "./Upcoming";
import { upcomingMeta, upcomingPicture } from "@/lib/upcoming";
import { Crumb, CardArt } from "../../ui";
import { ebaySearchUrl } from "@compfinder/core/marketplace.js";
import { relFor } from "@compfinder/core/epn.js";
import { cardCustomId } from "@/lib/epn-tag";
import { AdNote, PageHead } from "../../Brand";
// gbp from lib/money, NOT from ui: ui.js is "use client", so calling one of
// its exports on the server throws at request time. This page did exactly
// that, and only once the cards had prices to format.
import { gbp } from "@/lib/money";
import { totalGbp } from "@/lib/set-share";
import { cardPath, longDate } from "@/lib/market/format";

/**
 * A set's most expensive cards, off the eBay UK prices we keep (lib/set-board).
 *
 * Two jobs. "Most expensive cards in 151" is a query with real volume and the
 * kind of page someone links to, which an individual card page is not. And it
 * is the internal linking: every card with a page of its own is linked from
 * here, ranked or not.
 *
 * Costs no SoldComps requests.
 */
export const revalidate = 600;

const label = (c) => [c.name, c.number].filter(Boolean).join(" ");
const sales = (n) => `${n} ${n === 1 ? "sale" : "sales"}`;

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const set = await setView(slug);
  if (!set) return { title: "Set not found" };
  if (set.upcoming) {
    const m = upcomingMeta(set), images = [{ url: `/set/${slug}/share.png`, width: 1200, height: 630, alt: `${set.name}, ${upcomingPicture(set).line}` }];
    return { ...m, alternates: { canonical: `/set/${slug}` }, openGraph: { ...m, type: "website", images }, twitter: { card: "summary_large_image", ...m, images: [images[0].url] } };
  }
  const top = set.cards.find((c) => c.pence != null);
  const title = set.ranked ? `Most expensive ${set.name} cards: top ${set.cards.length}` : `${set.name} card values`;
  const description = set.ranked
    ? `${label(top)} leads ${set.name} at about ${gbp(top.pence)}. The top ${set.cards.length} by what they really sell for on eBay UK, with every sale behind each price.`
    : top
      ? `What ${set.name} cards sell for on eBay UK, such as ${top.name} at about ${gbp(top.pence)}. From real sold listings, with the junk left out and every sale there to see.`
      : `What the ${set.name} cards are worth on eBay UK, from real sold listings.`;

  // Only claimed when there is a leaderboard to draw — the same rule as a card
  // page's image: the route 404s on a set with nothing priced, and a claimed
  // image that 404s unfurls as a broken box, which is worse than the plain
  // link it replaced. `top` is that test, already loaded, so it costs nothing.
  const og = top
    ? [{ url: `/set/${slug}/share.png`, width: 1200, height: 630,
         alt: `${set.name} cards and their recent eBay UK sold prices` }]
    : null;

  return {
    title,
    description,
    // Too few prices to be a page for Google yet. Never a canonical and a noindex together.
    ...(set.thin ? { robots: { index: false, follow: true } } : { alternates: { canonical: `/set/${slug}` } }),
    openGraph: { title, description, type: "website", ...(og ? { images: og } : {}) },
    twitter: { card: og ? "summary_large_image" : "summary", title, description,
               ...(og ? { images: [og[0].url] } : {}) }
  };
}

export default async function SetPage({ params }) {
  const { slug } = await params;
  const set = await setView(slug);
  if (!set) notFound();
  if (set.upcoming) return <Upcoming set={set} />;
  const every = await everyCard(set);
  const { cards, ranked } = set, priced = cards.filter((c) => c.pence != null), first = cards[0];

  return (
    <main>
      <Crumb back="/sets" label="All sets" scope={ranked ? `Top ${cards.length}` : `${cards.length} ${cards.length === 1 ? "card" : "cards"}`} />

      {ranked ? (
        <PageHead title={`Most expensive ${set.name} cards`}>
          {label(first)} is {set.unsure ? "the most expensive we can price" : "top"}, at about {gbp(first.pence)} from {sales(first.used)}. These {cards.length} are in order of what they really
          sell for on eBay UK, and come to about {totalGbp(set.totalPence)} together. Tap one for every sale behind its price.
          {every && <> Or see <a className="link" href="#every-card">every card in the set</a>.</>}
        </PageHead>
      ) : (
        <PageHead title={`${set.name} card values`}>
          Priced from real eBay UK sold listings. This isn&rsquo;t every card in the set, and some of the most expensive may be missing. Search for any other.
          {priced.length < cards.length
            ? ` ${priced.length} of ${cards.length} have a current price. The rest are waiting on their next refresh.`
            : ""}
        </PageHead>
      )}
      <div className="sheet"><div className="screen">
        <div className="gallery">
          {cards.map((c, i) => (
            <a className="shelf" href={cardPath(c.q)} key={c.q}>
              <span className="stand"><CardArt src={c.image} alt={c.name} /></span>
              {c.pence != null && <b className="amount">{gbp(c.pence)}</b>}
              <b>{ranked ? `${i + 1}. ` : ""}{c.name}</b>
              <span>{[c.number, c.rarity].filter(Boolean).join(", ")}</span>
              <span>{c.used ? `${sales(c.used)} counted` : "Not priced yet"}</span>
            </a>
          ))}
        </div>

        <AdNote style={{ marginTop: 26 }} />
        <p><a className="link" href={ebaySearchUrl(`Pokemon ${set.name}`, { sold: false, customId: cardCustomId("set-browse", { set: set.name }) })}
              target="_blank" rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}>See {set.name} cards for sale on eBay</a></p>

        {set.waiting.length > 0 && (
          <section className="setlist">
            <h2>Might belong in the list</h2>
            <p className="body soft">Too few sales we trust to say what these sell for on eBay UK, so they have no place above. The prices here are Cardmarket&rsquo;s European averages, which aren&rsquo;t the same thing.</p>
            <CardLinks cards={set.waiting} price={(c) => c.guidePence} />
          </section>
        )}
        {set.more.length > 0 && (
          <section className="setlist">
            <h2>More {set.name} cards we price</h2>
            <CardLinks cards={set.more} price={(c) => c.pence} />
          </section>
        )}

        <p className="body soft" style={{ marginTop: 22 }}>
          {ranked && <>We look up the {set.name} cards with the highest Cardmarket averages, then put them in order of what they sell for on eBay UK, so a card Cardmarket rates low can be missing. Looked up {set.from === set.to ? `on ${longDate(set.to)}` : `between ${longDate(set.from)} and ${longDate(set.to)}`}. </>}
          Every price comes from real {set.name} sales on eBay UK, with the listings that would distort the
          answer taken out first: bundles and job lots, &ldquo;choose your card&rdquo; pick-lists, proxies and
          customs, damaged copies, and graded slabs, which trade as a different product. Click any card for the
          sales behind its number, including the ones we didn&rsquo;t count.
        </p>
        {every && <EveryCard name={set.name} every={every} />}
        <p className="body" style={{ marginTop: 22 }}>
          <a className="link" href="/sets">All sets</a>
          {" · "}
          <a className="link" href="/">Price a card that isn&rsquo;t listed here</a>
        </p>
      </div></div>
    </main>
  );
}

function CardLinks({ cards, price }) {
  return (
    <div className="pills">
      {cards.map((c) => <a className="pill" key={c.q} href={cardPath(c.q)}><b>{c.name}</b><span>{[c.number, price(c) != null && gbp(price(c))].filter(Boolean).join(", ")}</span></a>)}
    </div>
  );
}
