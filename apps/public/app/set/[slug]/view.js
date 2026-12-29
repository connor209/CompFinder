import { cache } from "react";
import { unstable_cache } from "next/cache";
import { findSet, loadSetCards } from "@/lib/card-page";
import { loadSetBoard } from "@/lib/set-board-store";
import { MIN_RANKED, TOP } from "@/lib/set-board";
import { findUpcoming } from "@/lib/upcoming";
import { loadSetVersions } from "@/lib/printings-store";
import { versionsOf } from "@/lib/printings";

/**
 * What a set page shows, for the page and its share picture alike. Ranked when
 * enough of the set has an eBay price; otherwise the cards we already had pages
 * for or the ones we hold for the set, which claim no order. Costs no SoldComps requests either way.
 */
const TEN_MINUTES = { revalidate: 600, tags: ["soldcomps-cache"] };
// Kept across deploys, so a change to what loadSetBoard returns needs a new name here, or the
// first visitor to each set is served the old shape. That was an error page on 2026-12-29.
const board = unstable_cache((slug) => loadSetBoard(slug), ["set-board-2"], TEN_MINUTES);
const versions = unstable_cache((name) => loadSetVersions(name), ["set-versions-1"], TEN_MINUTES);
const published = unstable_cache((slug) => loadSetCards(slug), ["set-cards"], TEN_MINUTES);

/**
 * Every card in the set and its versions, or null when the set hasn't been swept.
 * `view` is what the page above it shows: a card priced there keeps that price here.
 * It adds to the page, so failing to read it never takes the page down.
 */
export const everyCard = cache(async (view) => {
  let all = null;
  try { all = await versions(view.name); } catch (err) { console.error("set versions:", err?.message); }
  if (!all) return null;
  const known = new Map([...view.cards, ...view.more, ...view.waiting].filter((c) => /^\d{1,3}$/.test(c.number || "")).map((c) => [Number(c.number), c]));
  const cards = all.cards.map(({ found, guide, ...c }) => {
    const k = known.get(Number(c.number));
    return { ...c, q: k?.q || c.q, page: Boolean(k), versions: versionsOf({ set: view.name, row: c, found, gauges: all.gauges, guide, known: k?.pence ? k : null }) };
  });
  return { to: all.to, cards, priced: cards.filter((c) => c.versions.some((v) => v.pence)).length, guides: cards.some((c) => c.versions.some((v) => v.low)) };
});

/** null is "no such set". A read that failed on a set only the ranking knows throws, so it is never a 404. */
export const setView = cache(async (slug) => {
  if (!/^[a-z0-9-]{1,90}$/.test(slug)) return null;
  const ours = findSet(slug), soon = findUpcoming(slug);
  // Not out: no ranking, even if there is one. Those would be pre-order prices.
  if (soon && !soon.out) return { ...soon, upcoming: true, cards: [] };
  let b = null;
  try { b = await board(slug); } catch (err) { if (!ours) throw err; console.error("set page:", err?.message); }
  if (b?.ready) {
    // Every card with a page of its own keeps its link from here, ranked or not.
    const shown = new Set([...b.top, ...b.more, ...b.waiting].map((c) => c.q));
    return { ...b, ranked: true, cards: b.top, more: [...b.more, ...(ours?.cards || []).filter((c) => !shown.has(c.q)).map(({ q, name, number }) => ({ q, name, number, pence: null }))] };
  }
  const old = ours && await published(slug);
  if (old?.cards.length) return { ...old, ranked: false, more: [], waiting: [] };
  if (soon) return { ...soon, upcoming: true, cards: [] };
  // A set we have cards for is never a 404. Base Set was one for a day.
  const cards = b && [...b.top, ...b.more, ...b.unpriced].slice(0, TOP);
  return cards?.length ? { slug, name: b.name, released: b.released, ranked: false, thin: cards.filter((c) => c.pence != null).length < MIN_RANKED, cards, more: [], waiting: [] } : null;
});
