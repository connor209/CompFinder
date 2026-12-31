import { articlesAbout } from "@/lib/articles";
import { ReadAbout } from "../../articles/parts";
import { notFound } from "next/navigation";
import { everyCard, sealedOf, setView } from "./view";
import SetCards from "./SetCards";
import SetOwned from "./SetOwned";
import { ItemShelf } from "../../ItemPages";
import { Pct } from "../../Pct";
import { fullDate } from "@/lib/upcoming";
import { headlineBox } from "@/lib/set-cards";
import { itemPath } from "@/lib/market/items-shared";
import { Upcoming } from "./Upcoming";
import { upcomingMeta, upcomingPicture } from "@/lib/upcoming";
import { Crumb } from "../../ui";
import { ebaySearchUrl } from "@compfinder/core/marketplace.js";
import { relFor } from "@compfinder/core/epn.js";
import { cardCustomId } from "@/lib/epn-tag";
import { AdNote, PageHead } from "../../Brand";
// gbp from lib/money, NOT from ui: ui.js is "use client", so calling one of
// its exports on the server throws at request time. This page did exactly
// that, and only once the cards had prices to format.
import { gbp } from "@/lib/money";
import { totalGbp } from "@/lib/set-share";
import { longDate } from "@/lib/market/format";
import { figureOf } from "@/lib/set-cards";

/**
 * Every card in a set, most expensive first, off the eBay UK prices we keep
 * (lib/set-board) and Cardmarket's average, labelled, where we have none.
 *
 * Two jobs. "Most expensive cards in 151" is a query with real volume and the
 * kind of page someone links to, which an individual card page is not. And it
 * is the internal linking: every card with a page of its own is linked from
 * here.
 *
 * Costs no SoldComps requests.
 */
export const revalidate = 600;

const label = (c) => [c.name, c.number].filter(Boolean).join(" ");

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const set = await setView(slug);
  if (!set) return { title: "Set not found" };
  if (set.upcoming) {
    const m = upcomingMeta(set), images = [{ url: `/set/${slug}/share.png`, width: 1200, height: 630, alt: `${set.name}, ${upcomingPicture(set).line}` }];
    return { ...m, alternates: { canonical: `/set/${slug}` }, openGraph: { ...m, type: "website", images }, twitter: { card: "summary_large_image", ...m, images: [images[0].url] } };
  }
  const top = set.cards.find((c) => c.pence != null);
  const title = `${set.name} card list and prices, most expensive first`;
  const description = set.ranked
    ? `${label(top)} leads ${set.name} at about ${gbp(top.pence)}. Every card in the set, with what they really sell for on eBay UK.`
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
  const [all, sealed] = await Promise.all([everyCard(set), sealedOf(slug)]);
  // Only what the list draws: this goes to the browser once as a page and once as data.
  const cards = all
    ? all.cards.map((c) => ({ id: c.id, q: c.q, name: c.name, number: c.number, rarity: c.rarity, image: c.image, page: c.page, fig: figureOf(c),
        others: c.versions.filter((v) => v.printing !== "plain").map((v) => ({ key: v.printing, label: v.label, pence: v.pence })) }))
    : [...set.cards, ...set.more, ...set.waiting].map((c) => ({ q: c.q, name: c.name, number: c.number, rarity: c.rarity, image: c.image, page: true, others: [],
        fig: c.pence ? { kind: "sold", pence: c.pence, used: c.used } : { kind: "none", pence: 0 } }));
  const sold = cards.filter((c) => c.fig.kind === "sold").length, has = (kind) => cards.some((c) => c.fig.kind === kind);
  const together = cards.reduce((n, c) => n + (c.fig.kind === "sold" ? c.fig.pence : 0), 0), box = headlineBox(sealed);

  return (
    <main>
      <Crumb back="/sets" label="All sets" scope={`${cards.length} ${cards.length === 1 ? "card" : "cards"}`} />
      <PageHead title={`${set.name} cards`} info={
        <>
          <span><b>A price with sales under it</b> is what the card sold for on eBay UK, postage included. Graded, damaged, fake and bundled copies aren&rsquo;t counted.{set.ranked && <> Looked up {set.from === set.to ? `on ${longDate(set.to)}` : `between ${longDate(set.from)} and ${longDate(set.to)}`}.</>}</span>
          {(has("guide") || has("under")) && <span><b>European average</b> is Cardmarket&rsquo;s, for every condition together. We use it where too few have sold here to say.</span>}
          {has("range") && <span><b>Rough guide</b> is what &ldquo;pick your card&rdquo; listings usually charge for that kind of card in this set, or in its era if this one has too few.</span>}
          <span>Tap a card for every sale behind its price, or the version you have under it.</span>
        </>}>
        {set.released && `Released ${fullDate(set.released)}`}
      </PageHead>
      <div className="sheet"><div className="screen">
        <div className="setfigs">
          {sold >= 5 && <div><span>Set value</span><b>{totalGbp(together)}</b><span>eBay UK sold prices, {sold} of {cards.length} cards</span></div>}
          {box && <a href={itemPath(box)}>{box.image && <img src={box.image} alt="" loading="lazy" />}<span>{box.label}</span><b>{gbp(box.pence)}</b><span>{box.month != null ? <><Pct value={box.month} /> in 30 days, European average</> : "European average"}</span></a>}
          <SetOwned cards={cards.filter((c) => c.id).map((c) => c.id)} />
        </div>
        <SetCards cards={cards} sealed={sealed.length}>{sealed.length > 0 && <><p className="body" style={{ marginBottom: 24 }}>Unopened {set.name}, at Cardmarket&rsquo;s European averages, not UK sold prices.</p><ItemShelf items={sealed} /></>}</SetCards>
        <ReadAbout articles={articlesAbout({ set: set.name })} />
        <AdNote style={{ marginTop: 34 }} />
        <p><a className="link" href={ebaySearchUrl(`Pokemon ${set.name}`, { sold: false, customId: cardCustomId("set-browse", { set: set.name }) })}
              target="_blank" rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}>See {set.name} cards for sale on eBay</a></p>
      </div></div>
    </main>
  );
}
