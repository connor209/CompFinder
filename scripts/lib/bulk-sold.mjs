/**
 * One eBay search shared by a dozen cards of a set, and the sales dealt back out
 * to the right card and printing. No network and no database, so the check can
 * run it. Reading a title wrong here files a sale under the wrong card, so
 * anything that isn't plain goes to nobody.
 */
import { setTotal } from "../../apps/public/lib/set-totals.js";

/** What one search holds, and the longest search /api/price takes. */
export const PER_SEARCH = 12, LONGEST = 120;
// "Select your card" lists and sealed boxes were a quarter of the first test's results.
const NOT_THESE = " -choose -pick -select -singles -sealed", NOR_SLABS = " -psa -cgc";
const plainNumber = (n) => /^\d{1,3}$/.test(String(n || "").trim());

/** One row a number, the ordinary printing, in number order. Rows whose number isn't a plain one are left out. */
export function cardsOf(rows) {
  const by = new Map();
  for (const r of [...rows].sort((a, b) => a.cardmarket_id - b.cardmarket_id)) {
    if (!plainNumber(r.collector_number) || /promo|fixed|code card/i.test(r.rarity || "")) continue;
    if (!by.has(Number(r.collector_number))) by.set(Number(r.collector_number), r);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => r);
}

/** `cards` in groups, each with the one search that covers it. eBay reads (a,b,c) as "any of these". */
export function searchesFor(set, cards, per = PER_SEARCH) {
  const total = setTotal(set), words = String(set).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), out = [];
  let group = [];
  // The card numbered as the set's total: "217" is in every "/217" title, so it took the whole search.
  const swallows = (c) => Number(c.collector_number) === total;
  const text = (g) => `${words} (${g.map((c) => c.collector_number).join(",")})${NOT_THESE}${g.some((c) => Number(c.collector_number) > total) ? NOR_SLABS : ""}`;
  for (const c of cards.filter((x) => !swallows(x))) {
    if (group.length && (group.length >= per || text([...group, c]).length > LONGEST)) { out.push({ cards: group, query: text(group) }); group = []; }
    group.push(c);
  }
  if (group.length) out.push({ cards: group, query: text(group) });
  // By its own name instead, on its own.
  for (const c of cards.filter(swallows)) out.push({ cards: [c], query: `${words} ${String(c.name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} ${c.collector_number}${NOT_THESE}`.slice(0, LONGEST) });
  return out;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PATTERN = /\((?:[^)]*\b(?:ball|energy|rocket|symbol|pattern)\b[^)]*)\)|\b(?:pok[eé]|love|friend|quick|dusk|great|ultra|master)\s*-?\s*ball\b|\benergy\s+(?:symbol|pattern|reverse)\b|\brocket\s+(?:symbol|pattern|reverse)\b/giu;
const REVERSE = /\brev(?:erse)?\b(?:[\s-]*(?:holo(?:foil)?|foil))?/giu, COSMOS = /\bcosmos\b(?:\s*holo)?/giu;

/**
 * Which printing a title is of: plain, reverse, energy, ball or cosmos. The
 * card's own name goes first, or "Ultra Ball" is a ball pattern and "Prism
 * Energy" an energy one. `title` comes back without the printing's words, so the
 * pricing rules judge it as the card and not as "a different printing".
 */
export function printingOf(title, name) {
  const own = String(name || "").trim(), rest = own ? String(title).replace(new RegExp(esc(own).replace(/['’]/g, "['’]?"), "iu"), " \u0001 ") : String(title);
  const pattern = (rest.match(PATTERN) || []).join(" ");
  const kind = /\bball\b/i.test(pattern) ? "ball" : pattern ? "energy" : rest.search(COSMOS) >= 0 ? "cosmos" : rest.search(REVERSE) >= 0 ? "reverse" : "plain";
  return { kind, title: kind === "plain" ? String(title) : rest.replace(PATTERN, " ").replace(COSMOS, " ").replace(REVERSE, " ").replace("\u0001", own).replace(/\s+/g, " ").trim() };
}

/** The sales that print this card's number over its set's total, by printing. Each sale once. */
export function salesOf(card, total, sales) {
  const number = Number(card.number), seen = new Set(), out = {};
  for (const s of sales) {
    const at = [...String(s.title || "").matchAll(/(?<!\d)(\d{1,3})\s*\/\s*(\d{1,3})(?!\d)/g)];
    // Two different cards' numbers is a sale of both.
    if (!at.length || !at.every((m) => Number(m[1]) === number && Number(m[2]) === total)) continue;
    const id = `${s._source?.itemId}|${s._source?.endedAt}|${s.itemPricePence}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const p = printingOf(s.title, card.name);
    (out[p.kind] ||= []).push({ ...s, title: p.title });
  }
  return out;
}

export default { PER_SEARCH, LONGEST, cardsOf, searchesFor, printingOf, salesOf };
