/**
 * The cards with a page for the index because a set page ranks them, beside the
 * hand-made list in published-cards.js. Pure. The morning job writes the list to
 * post_facets, so a new set's cards join by themselves.
 *
 * A card is only ever ADDED. Coming 21st one week, or a price going stale, must
 * not flip its page between indexed and not: that is slow to undo at Google.
 * The sitemap is what drops a card with no current price.
 *
 * Stored by set as { sets: { slug: { name, cards: [[id, q, name, number]] } } }.
 */
import { normaliseQuery } from "./card-query.js";

export const NONE = { sets: {} };

/** `boards` are ready set boards. `isOurs(q)` says a card already has a page off the hand-made list. */
export function addRanked(before, boards, isOurs = () => false) {
  const sets = {}, ids = new Set(), qs = new Set();
  const add = (slug, name, [id, q, card, number]) => {
    const key = normaliseQuery(q || "");
    if (!key || ids.has(id) || qs.has(key) || isOurs(q)) return;
    ids.add(id); qs.add(key);
    (sets[slug] ||= { name, cards: [] }).cards.push([id, q, card, number]);
  };
  for (const [slug, s] of Object.entries(before?.sets || {})) for (const c of s.cards) add(slug, s.name, c);
  for (const b of boards) if (b.ready) for (const c of b.top) add(b.slug, b.name, [c.id, c.q, c.name, c.number]);
  return { sets };
}

const entry = (slug, s, [id, q, name, number]) => ({ id, q, name, number, set: s.name, slug, ranked: true });

export const rankedEntries = (list) => Object.entries(list?.sets || {}).flatMap(([slug, s]) => s.cards.map((c) => entry(slug, s, c)));

export function findRanked(list, query) {
  const want = normaliseQuery(query || "");
  if (want) for (const [slug, s] of Object.entries(list?.sets || {})) for (const c of s.cards) if (normaliseQuery(c[1]) === want) return entry(slug, s, c);
  return null;
}
