/** Which cards get a near mint and a played price today. Pure: scripts/check-conditions.mjs pins it. */
export const BEFORE = "2017-01-31", MIN_PENCE = 5000, MIN_UK = 5, EVERY_DAYS = 28;
/** Two searches a card, and each can cost one more for its accepted offers. */
export const MOST_EACH = 4;
export const DAY_MOST = 64;
export const PASS = "near mint and played", SET = "older cards by condition";

/** Older cards worth £50 or more that UK sellers sell: condition matters most there. The longest unseen first. */
export function dueCards({ looks, items, kept, now = Date.now() }) {
  const old = new Map(items.filter((x) => x.released && x.released < BEFORE).map((x) => [Number(x.id), x])), seen = new Set(), was = new Map(kept.map((r) => [r.q, Date.parse(r.looked_at)]));
  const all = looks.filter((l) => old.has(Number(l.id)) && l.uk_pence >= MIN_PENCE && l.uk_used >= MIN_UK && !seen.has(l.q) && seen.add(l.q));
  const due = all.filter((l) => !(now - (was.get(l.q) || 0) < EVERY_DAYS * 86400000));
  return { all, due: due.sort((a, b) => (was.get(a.q) || 0) - (was.get(b.q) || 0) || b.uk_pence - a.uk_pence || a.id - b.id) };
}

/** How many cards fit: never past DAY_MOST lookups, nor half of what our jobs have left today. */
export const roomFor = (left) => Math.max(0, Math.floor(Math.min(DAY_MOST, left / 2) / MOST_EACH));

/**
 * Is eBay still applying the filter? If its wording changes it is ignored, every
 * sale comes back both times, and "played" would be a price for anything. "yes"
 * needs proof, so nothing is saved until a run has it.
 */
export function filterWorks(looks) {
  const t = looks.reduce((s, o) => ({ shared: s.shared + o.shared, of: s.of + o.of }), { shared: 0, of: 0 });
  return t.of < 10 ? "unsure" : t.shared > t.of / 2 ? "no" : "yes";
}
