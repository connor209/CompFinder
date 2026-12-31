/** Which cards get a price for each condition today. Pure: scripts/check-conditions.mjs pins it. */
export const BEFORE = "2017-01-31", MIN_PENCE = 5000, MIN_UK = 5, EVERY_DAYS = 28;
/** Two searches that can each cost one more for their accepted offers, then two that can't. */
export const MOST_EACH = 6;
/** About 450 cards at 6 is 34 days, inside the 45 a price is good for (GOOD_FOR_DAYS). */
export const DAY_MOST = 80;
export const PASS = "one price a condition", SET = "older cards by condition";

/** Older cards worth £50 or more that UK sellers sell: condition matters most there. The longest
 *  unseen first, and a row from before the four were priced apart (migration 070) was never seen. */
export function dueCards({ looks, items, kept, now = Date.now() }) {
  const old = new Map(items.filter((x) => x.released && x.released < BEFORE).map((x) => [Number(x.id), x])), seen = new Set(), was = new Map(kept.filter((r) => r.hp_used != null).map((r) => [r.q, Date.parse(r.looked_at)]));
  const all = looks.filter((l) => old.has(Number(l.id)) && l.uk_pence >= MIN_PENCE && l.uk_used >= MIN_UK && !seen.has(l.q) && seen.add(l.q));
  const due = all.filter((l) => !(now - (was.get(l.q) || 0) < EVERY_DAYS * 86400000));
  return { all, due: due.sort((a, b) => (was.get(a.q) || 0) - (was.get(b.q) || 0) || b.uk_pence - a.uk_pence || a.id - b.id) };
}

/** How many cards fit: never past DAY_MOST lookups, nor half of what our jobs have left today. */
export const roomFor = (left) => Math.max(0, Math.floor(Math.min(DAY_MOST, left / 2) / MOST_EACH));

/**
 * Is eBay still applying the filter? If its wording changes it is ignored, every
 * sale comes back both times, and "played" would be a price for anything. "yes"
 * needs proof, so nothing is saved until a run has it. Each pair of searches is
 * asked by itself: one word eBay has changed mustn't hide among the others.
 */
export function filterWorks(looks) {
  const t = looks.reduce((s, o) => ({ shared: s.shared + o.shared, of: s.of + o.of }), { shared: 0, of: 0 });
  return t.of < 10 ? "unsure" : t.shared > t.of / 2 ? "no" : "yes";
}
