import { unstable_cache } from "next/cache";
import CardScreen from "./CardScreen";
import { windowFromParam } from "@/lib/windows";
import { pokemonLinks } from "../../pokemon/cached";
import { pokemonInQuery, pokemonOn } from "@/lib/market/pokemon";
import { articlePath, articlesAbout } from "@/lib/articles";
import { knownCard } from "@/lib/known-card";
import { rankedCards } from "@/lib/ranked-store";
import { serverCard, findPublished, siblingsOf, cardPageDirectives } from "@/lib/card-page";

/**
 * The answer lives at its own URL so it can be shared, linked and cached —
 * "what's this worth" is a thing people send each other a link to.
 * The query is the slug: specific enough to price ("Magikarp 203 Paldea
 * Evolved"), loose enough that a half-typed one still resolves.
 */
/**
 * The two Supabase reads behind a server-rendered price, memoised.
 *
 * The obvious fix was to let the CDN hold the whole page, and it isn't
 * available: the route reads searchParams for the 30/90-day window, which
 * makes it dynamic, and Vercel overrides Cache-Control on dynamic responses
 * whatever next.config asks for. That override doesn't happen under
 * `next start`, which is how the first attempt reached production before being
 * found out. So the DATA is cached rather than the HTML — which is where the
 * time was going anyway: two round trips per view for an answer that only
 * moves when the warmer runs.
 *
 * It lives here rather than in lib/card-page.js on purpose. That module is
 * imported by the check scripts under bare node, where next/cache doesn't
 * resolve at all — and caching policy belongs to the route rather than the
 * data layer regardless.
 *
 * Two minutes: short enough that a warmer run shows on the page almost at
 * once, long enough that a burst on one card is a single read.
 */
const cachedServerCard = unstable_cache(
  async (query, windowDays) => serverCard(query, windowDays, (await rankedCards()) || undefined),
  ["server-card"],
  { revalidate: 120, tags: ["soldcomps-cache"] }
);

/** Which card this is, for its picture and name while the price is looked up. Null when we can't say or can't look. */
const cachedKnown = unstable_cache((query) => knownCard(query), ["known-card"], { revalidate: 3600 });
const known = (query) => cachedKnown(query).catch((err) => { console.error("card page:", err?.message); return null; });

export async function generateMetadata({ params }) {
  const { q } = await params;
  const query = decodeURIComponent(q || "");
  const ranked = await rankedCards();
  const title = query ? `${query} value: eBay UK sold prices` : "What's it worth?";
  const description = `Real eBay UK sold prices for ${query}, and the cheapest one you could buy today.`;
  const og = ogImageFor(query, ranked);
  // Canonical and noindex come from ONE lookup and are mutually exclusive —
  // see cardPageDirectives. Either the same card reachable under every
  // spelling, ordering and typo is consolidated onto the published one, or
  // this URL is not a page for the index at all. `robots: null` leaves the
  // site-wide answer in layout.js untouched, so the flag stays the one place
  // that decides whether search engines are welcome here yet.
  const { canonical, robots } = cardPageDirectives(query, ranked);

  return {
    title,
    description,
    alternates: canonical ? { canonical } : undefined,
    ...(robots ? { robots } : {}),
    openGraph: { title, description, type: "website", ...(og ? { images: [og] } : {}) },
    twitter: { card: og ? "summary_large_image" : "summary", title, description,
               ...(og ? { images: [og.url] } : {}) }
  };
}

/**
 * The picture a link to this card unfurls as, in Discord, WhatsApp or a
 * Facebook post — the places people actually pass a price around.
 *
 * Published cards only, and the same reason as the canonical above: the image
 * route can only read the cache, and the cache only holds cards we publish.
 * Claiming an image we cannot draw would unfurl as a broken one, which is
 * worse than the plain link this replaces. `findPublished` is a manifest
 * lookup, so gating on it costs nothing on a page render.
 */
function ogImageFor(query, ranked) {
  const entry = findPublished(query, ranked || undefined);
  if (!entry) return undefined;
  return {
    url: `/card/${encodeURIComponent(entry.q)}/share.png`,
    width: 1200,
    height: 630,
    alt: `${entry.q} — recent eBay UK sold prices`
  };
}

export default async function CardPage({ params, searchParams }) {
  const { q } = await params;
  // The sold window lives in the URL rather than in component state, so the
  // workings link carries it and a shared link reproduces what the sender saw.
  const { days } = (await searchParams) || {};
  const query = decodeURIComponent(q || "");
  const window = windowFromParam(days);

  // Which Pokémon it is, for the way through to all of that Pokémon's cards.
  // A published card's own name is surer than whatever was typed.
  const ranked = (await rankedCards()) || undefined;
  const published = findPublished(query, ranked);

  // For a card we publish, read the price out of the cache here so it is in
  // the HTML. Everything else — and any published card not currently warm —
  // gets null and the browser fetches exactly as it did before. Reading only;
  // a crawler never costs a SoldComps request. See lib/card-page.js.
  const [initial, card, pokemon] = await Promise.all([
    cachedServerCard(query, window),
    known(query),
    pokemonLinks(published ? pokemonOn(published.name) : pokemonInQuery(query))
  ]);

  // Manifest-only, so it costs nothing: the set this card belongs to and six
  // others from it, for the strip at the bottom. Unpublished cards get null
  // and the strip simply doesn't render.
  const { set, siblings } = siblingsOf(query, 6, ranked);

  return <CardScreen query={query} initial={initial} known={card} set={set} siblings={siblings} pokemon={pokemon}
    articles={articlesAbout({ q: published?.q || query }).map((a) => ({ slug: a.slug, title: a.title, path: articlePath(a) }))} />;
}
