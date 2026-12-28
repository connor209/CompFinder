/**
 * A set's most expensive cards, off the eBay prices the tracker keeps
 * (migration 054). Pure, so the page, the /sets list, the share picture, the
 * sitemap and the checks all rank a set the same way.
 *
 * Cardmarket's averages decide which cards get looked up, and eBay UK sold
 * prices decide the order. A card that might belong but has no price we can
 * stand behind is named apart from the ranking, never left out quietly and
 * never slotted in on the other kind of price.
 */
export const TOP = 20, MAX_AGE_DAYS = 35, MIN_RANKED = 5, WAITING = 8, FLOOR_PENCE = 500;
const DAY = 86400000;

/** The price, or null when it's too old, too thin, or matched on the name alone (those keep no sales: see readLook). */
function priceOf(look, now) {
  if (!look || look.pence == null || !look.looked_at || now - Date.parse(look.looked_at) > MAX_AGE_DAYS * DAY) return null;
  return look.kept === 0 ? null : look.pence;
}

/** `items` are post_items rows of one set, `looks` card id to its sold_cards row. */
export function setBoard(items, looks, now = Date.now()) {
  // Cardmarket lists some cards twice, and both are priced from the same sales.
  const byQ = new Map();
  for (const x of [...items].sort((a, b) => b.pence - a.pence || a.id - b.id)) if (x.q && !byQ.has(x.q)) byQ.set(x.q, x);
  const cards = [...byQ.values()].map((x) => {
    const look = looks.get(x.id), pence = priceOf(look, now);
    return { id: x.id, q: x.q, name: x.name, number: x.number, rarity: x.rarity, image: x.image, guidePence: x.pence, pence,
      used: pence == null ? 0 : look.uk_pence === pence ? look.uk_used : look.used, lookedAt: pence == null ? null : String(look.looked_at).slice(0, 10) };
  });
  const priced = cards.filter((c) => c.pence != null).sort((a, b) => b.pence - a.pence || b.used - a.used || a.id - b.id), top = priced.slice(0, TOP);
  const floor = priced.length >= TOP ? top.at(-1).pence : FLOOR_PENCE;
  const maybe = cards.filter((c) => c.pence == null && c.guidePence >= floor);
  const days = top.map((c) => c.lookedAt).sort();
  return { top, waiting: maybe.slice(0, WAITING), waitingCount: maybe.length, from: days[0] || null, to: days.at(-1) || null, totalPence: top.reduce((n, c) => n + c.pence, 0) };
}
