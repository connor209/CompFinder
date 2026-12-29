/**
 * A set's most expensive cards, off the eBay prices the tracker keeps
 * (migration 054). Pure, so the page, the /sets list, the share picture, the
 * sitemap and the checks all rank a set the same way.
 *
 * Cardmarket's averages decide which cards get looked up, and eBay UK sold
 * prices decide the order. A card that might belong but has no price we can
 * stand behind is named apart from the ranking: never left out quietly, and
 * never slotted in on the other kind of price.
 */
export const TOP = 20, MIN_RANKED = 5, MIN_SALES = 3;
/** The tracker gets round every set in about six weeks when visitors need the lookups. The page says when. */
export const MAX_AGE_DAYS = 60;
/** On this few sales, a price this many times off Cardmarket's is more likely wrong than a find. */
const THIN = 5, FAR = 3;
const DAY = 86400000;
const middle = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };

/** { pence, used } or null. `kept` is how many of its sales we hold: none means it was matched on the name alone. */
export function priceOf(x, look, now) {
  if (!look || look.pence == null || look.kept === 0 || !look.looked_at || now - Date.parse(look.looked_at) > MAX_AGE_DAYS * DAY) return null;
  const used = look.uk_used >= THIN && look.uk_pence === look.pence ? look.uk_used : look.used;
  if (used < MIN_SALES) return null;
  const off = look.pence / x.pence;
  return used < THIN && (off > FAR || off < 1 / FAR) ? null : { pence: look.pence, used };
}

/** `items` are one set's post_items rows, `looks` card id to its sold_cards row. */
export function setBoard(items, looks, now = Date.now()) {
  // Cardmarket lists some cards twice, and both are priced from the same sales.
  const byQ = new Map();
  for (const x of [...items].sort((a, b) => b.pence - a.pence || a.id - b.id)) if (x.q && !byQ.has(x.q)) byQ.set(x.q, x);
  const cards = [...byQ.values()].map((x) => {
    const look = looks.get(x.id), p = priceOf(x, look, now);
    return { id: x.id, q: x.q, name: x.name, number: x.number, rarity: x.rarity, image: x.image, guidePence: x.pence, pence: p?.pence ?? null, used: p?.used ?? 0,
      looked: !!look?.looked_at, lookedAt: p ? String(look.looked_at).slice(0, 10) : null };
  });
  const priced = cards.filter((c) => c.pence != null).sort((a, b) => b.pence - a.pence || b.used - a.used || a.id - b.id);
  // Nothing goes in the list if a card we never looked up is likelier to belong.
  // What that one would fetch is guessed from this set's own gap between the two
  // prices: Cardmarket's Base Set averages have 1st Editions in them.
  const gap = middle(priced.map((c) => c.pence / c.guidePence)) || 1;
  const unseen = Math.max(0, ...cards.filter((c) => !c.looked).map((c) => c.guidePence)) * gap;
  const top = priced.slice(0, TOP).filter((c) => c.pence >= unseen), shown = new Set(top.map((c) => c.id)), days = top.map((c) => c.lookedAt).sort();
  // Looked up, with nothing we can stand behind, and dear enough to have made it.
  const last = top.at(-1)?.pence ?? 0, waiting = cards.filter((c) => c.pence == null && c.looked && c.guidePence * gap >= last).slice(0, 10);
  return {
    top, more: priced.filter((c) => !shown.has(c.id)), waiting,
    // For a set with no ranking yet: what it would most likely be made of.
    unpriced: cards.filter((c) => c.pence == null).slice(0, TOP),
    // The real number one may be a card we couldn't price, and the page has to say so.
    unsure: waiting.some((c) => c.guidePence * gap > (top[0]?.pence ?? 0)),
    ready: top.length >= MIN_RANKED, from: days[0] || null, to: days.at(-1) || null, totalPence: top.reduce((n, c) => n + c.pence, 0)
  };
}

/** One set as a row of the /sets list. */
export const indexRow = ({ slug, name, released }, b) => ({ slug, name, released: released || null, cards: b.top.length, priced: b.top.length, totalPence: b.totalPence, to: b.to,
  top: { name: b.top[0].name, number: b.top[0].number, image: b.top[0].image, pence: b.top[0].pence, q: b.top[0].q } });
