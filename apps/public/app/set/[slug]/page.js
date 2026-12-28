import { cache } from "react";
import { unstable_cache } from "next/cache";
import { notFound } from "next/navigation";
import { loadSetCards, publishedSets } from "@/lib/card-page";
import { Crumb, CardArt } from "../../ui";
import { ebaySearchUrl } from "@compfinder/core/marketplace.js";
import { relFor } from "@compfinder/core/epn.js";
import { cardCustomId } from "@/lib/epn-tag";
import { AdNote, PageHead } from "../../Brand";
// gbp from lib/money, NOT from ui: ui.js is "use client", so calling one of
// its exports on the server throws at request time. This page did exactly
// that, and only once the cards had prices to format.
import { gbp } from "@/lib/money";

/**
 * Every card in one set, dearest first.
 *
 * Two jobs. "Most valuable cards in Prismatic Evolutions" is a query with real
 * volume and the kind of page someone links to, which an individual card page
 * is not. And it is the internal linking: before this, each card page's only
 * outbound link was back to the home page, so 450 URLs sat at the end of dead
 * ends with the sitemap as their sole route in — a poor way to get a site
 * understood, since Google leans on internal links to judge what matters.
 *
 * Costs no SoldComps requests. Every price here is already in the cache.
 */
export const revalidate = 600;

const KNOWN = new Set(publishedSets().map((s) => s.slug));

// One catalogue read and one cache read per set, memoised for ten minutes —
// the underlying prices only move when the warmer runs, which is weekly.
const cachedSet = unstable_cache((slug) => loadSetCards(slug), ["set-cards"], {
  revalidate: 600,
  tags: ["soldcomps-cache"]
});
// generateMetadata and the component are separate calls into this module.
const getSet = cache((slug) => cachedSet(slug));

export async function generateMetadata({ params }) {
  const { slug } = await params;
  if (!KNOWN.has(slug)) return { title: "Set not found" };
  const set = await getSet(slug);
  if (!set) return { title: "Set not found" };
  const top = set.cards.find((c) => c.pence != null);
  const title = `${set.name} card values`;
  const description = top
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
    alternates: { canonical: `/set/${slug}` },
    openGraph: { title, description, type: "website", ...(og ? { images: og } : {}) },
    twitter: { card: og ? "summary_large_image" : "summary", title, description,
               ...(og ? { images: [og[0].url] } : {}) }
  };
}

export default async function SetPage({ params }) {
  const { slug } = await params;
  if (!KNOWN.has(slug)) notFound();
  const set = await getSet(slug);
  if (!set || !set.cards.length) notFound();

  const priced = set.cards.filter((c) => c.pence != null);

  return (
    <main>
      <Crumb back="/sets" label="All sets" scope={`${set.cards.length} ${set.cards.length === 1 ? "card" : "cards"}`} />

      <PageHead title={`${set.name} card values`}>
          {/* The published cards were picked once, and not by price, so this can't claim to be a set's top cards. */}
          Priced from real eBay UK sold listings. This isn&rsquo;t every card in the set, and some of the most expensive may be missing. Search for any other.
          {priced.length < set.cards.length
            ? ` ${priced.length} of ${set.cards.length} have a current price. The rest are waiting on their next refresh.`
            : ""}
      </PageHead>
      <div className="sheet"><div className="screen">
        <div className="gallery">
          {set.cards.map((c) => (
            <a className="shelf" href={`/card/${encodeURIComponent(c.q)}`} key={c.q}>
              <span className="stand"><CardArt src={c.image} alt={c.name} /></span>
              {c.pence != null && <b className="amount">{gbp(c.pence)}</b>}
              <b>{c.name}</b>
              <span>{[c.number, c.rarity].filter(Boolean).join(", ")}</span>
              <span>{c.used ? `${c.used} ${c.used === 1 ? "sale" : "sales"} counted` : "Not priced yet"}</span>
            </a>
          ))}
        </div>

        <AdNote style={{ marginTop: 26 }} />
        <p><a className="link" href={ebaySearchUrl(`Pokemon ${set.name}`, { sold: false, customId: cardCustomId("set-browse", { set: set.name }) })}
              target="_blank" rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}>See {set.name} cards for sale on eBay</a></p>

        <p className="body soft" style={{ marginTop: 22 }}>
          Every price comes from real {set.name} sales on eBay UK, with the listings that would distort the
          answer taken out first: bundles and job lots, &ldquo;choose your card&rdquo; pick-lists, proxies and
          customs, damaged copies, and graded slabs, which trade as a different product. Click any card for the
          sales behind its number, including the ones we didn&rsquo;t count.
        </p>
        <p className="body">
          <a className="link" href="/sets">All sets</a>
          {" · "}
          <a className="link" href="/">Price a card that isn&rsquo;t listed here</a>
        </p>
      </div></div>
    </main>
  );
}
