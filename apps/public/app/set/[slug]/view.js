import { cache } from "react";
import { unstable_cache } from "next/cache";
import { findSet, loadSetCards } from "@/lib/card-page";
import { loadSetBoard } from "@/lib/set-board-store";
import { findUpcoming } from "@/lib/upcoming";

/**
 * What a set page shows, for the page and its share picture alike. Ranked when
 * enough of the set has an eBay price; otherwise the cards we already had pages
 * for, which claim no order. Costs no SoldComps requests either way.
 */
const TEN_MINUTES = { revalidate: 600, tags: ["soldcomps-cache"] };
const board = unstable_cache((slug) => loadSetBoard(slug), ["set-board"], TEN_MINUTES);
const published = unstable_cache((slug) => loadSetCards(slug), ["set-cards"], TEN_MINUTES);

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
  return soon ? { ...soon, upcoming: true, cards: [] } : null;
});
