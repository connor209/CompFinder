import { pricedCards, publishedSets } from "@/lib/card-page";
import { rankedCards } from "@/lib/ranked-store";
import { loadSetIndex } from "@/lib/set-board-store";
import { articlePath, listArticles } from "@/lib/articles";
import { siteUrl } from "@/lib/indexing";
import { withUpcoming } from "@/lib/upcoming";
import { loadSnapshot } from "@/lib/market/read";
import { loadItems, loadPokemonIndex } from "@/lib/market/items";
import { gradingBoard } from "@/lib/grading";
import { receiptsBoard } from "@/lib/receipts";
import { publishedSums } from "./sets/cached-sets";
import { todaysGame } from "./play/cached";
import { pokemonDirectives, pokemonPath } from "@/lib/market/pokemon";

/**
 * Only pages with something on them.
 *
 * Any string is a valid /card/<query> URL, so a sitemap could list anything.
 * It lists the published cards that currently have a cached price, and nothing
 * else: an unwarmed card page is honest but thin, and submitting hundreds of
 * thin pages demotes the good ones with them rather than just themselves. The
 * list grows as the warmer works through the set.
 *
 * If Supabase is unreachable this returns the static pages rather than
 * throwing — a sitemap that 500s is worse than a short one.
 */
export const revalidate = 21600; // six hours; the set moves in batches, not continuously

export default async function sitemap() {
  const base = siteUrl();
  const now = new Date();

  const staticPages = [
    { url: `${base}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    // Above privacy and the changelog on purpose: this is the page that leads
    // to every set page, which lead to every card page.
    { url: `${base}/sets`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/changelog`, lastModified: now, changeFrequency: "monthly", priority: 0.3 }
  ];

  // Drafts, and ones whose day hasn't come, aren't in this list.
  const articles = listArticles();
  if (articles.length) staticPages.push({ url: `${base}/articles`, lastModified: new Date(articles[0].date), changeFrequency: "weekly", priority: 0.6 });
  for (const a of articles) staticPages.push({ url: `${base}${articlePath(a)}`, lastModified: new Date(a.corrections.at(-1)?.date || a.date), changeFrequency: "monthly", priority: 0.7 });

  // Only once there is a snapshot: before that they say "not ready yet".
  const market = await loadSnapshot();
  if (market) {
    for (const path of ["", "/movers", "/vintage", "/mid-era", "/modern", "/sleepers", "/artists"]) {
      staticPages.push({ url: `${base}/market${path}`, lastModified: new Date(market.asOf), changeFrequency: "daily", priority: 0.9 });
    }
    for (const a of market.artists) staticPages.push({ url: `${base}/artist/${a.slug}`, lastModified: new Date(market.asOf), changeFrequency: "weekly", priority: 0.6 });
  }

  for (const [path, where] of [["/sealed", { kind: "sealed" }], ["/japanese", { kind: "card", lang: "ja" }]]) {
    const newest = (await loadItems({ ...where, size: 1 }))?.rows[0];
    if (newest) staticPages.push({ url: `${base}${path}`, lastModified: new Date(newest.asOf), changeFrequency: "daily", priority: 0.8 });
  }

  // Only while there are enough cards on it to be a page. It carries its own
  // noindex the rest of the time, off the same function.
  const all = await publishedSums().catch(() => null), receipts = receiptsBoard(all);
  const grading = gradingBoard(all);
  if (receipts.ready) staticPages.push({ url: `${base}/receipts`, lastModified: new Date(receipts.to || now), changeFrequency: "weekly", priority: 0.7 });
  if (grading.ready) staticPages.push({ url: `${base}/grading`, lastModified: new Date(grading.to || now), changeFrequency: "weekly", priority: 0.8 });

  // Noindex on a day with no game, off the same read.
  if (await todaysGame()) staticPages.push({ url: `${base}/play`, lastModified: now, changeFrequency: "daily", priority: 0.7 });

  // The page and this list ask the same function, so a Pokémon too thin to be
  // indexed is never submitted either.
  const pokemon = await loadPokemonIndex();
  if (pokemon) {
    const lastModified = new Date(pokemon.asOf);
    staticPages.push({ url: `${base}/pokemon`, lastModified, changeFrequency: "daily", priority: 0.8 });
    for (const p of pokemon.list) {
      if (pokemonDirectives(pokemonPath(p.slug), { count: p.en + p.ja, plain: true }).alternates) {
        staticPages.push({ url: `${base}${pokemonPath(p.slug)}`, lastModified, changeFrequency: "weekly", priority: 0.7 });
      }
    }
  }

  // Without the card prices the set pages still go in.
  const queries = await pricedCards((await rankedCards()) || undefined).catch(() => []);

  // Set pages carry the queries with volume that individual cards don't
  // ("most valuable cards in 151"), and they are how a crawler reaches the
  // cards. Every published set has a page, priced or not — unlike the cards,
  // a set page with some prices missing still lists real cards and reads as a
  // real page, so the thin-content reasoning doesn't apply the same way.
  // The ranked sets, and the older ones that have a page without a ranking.
  const { sets: listed, soon } = withUpcoming([...new Map([...((await loadSetIndex())?.sets || []), ...publishedSets()].map((s) => [s.slug, s])).values()]);
  // One that isn't out, or has just come out, has a page of facts instead.
  const sets = [...listed, ...soon];

  return [
    ...staticPages,
    ...sets.map((set) => ({
      url: `${base}/set/${set.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      // Above the individual cards: a set page carries more of the volume and
      // is the route by which the cards get found.
      priority: 0.8
    })),
    ...queries.map((q) => ({
      url: `${base}/card/${encodeURIComponent(q)}`,
      lastModified: now,
      // Prices refresh in batches, so "daily" would be a claim we don't honour
      // and Google discounts a changefreq it can't corroborate.
      changeFrequency: "weekly",
      priority: 0.7
    }))
  ];
}
