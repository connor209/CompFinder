/**
 * One eBay search shared by a dozen cards of a set, and the sales dealt back out
 * to the right card and printing. No network and no database, so the check can
 * run it. Reading a title wrong here files a sale under the wrong card, so
 * anything that isn't plain goes to nobody.
 */
import { setTotal } from "../../apps/public/lib/set-totals.js";
import { SV_ERA } from "../../apps/public/lib/strays.js";
import { PATTERN_SETS, isLow } from "../../apps/public/lib/printings.js";

/** What one search holds, and the longest search /api/price takes. */
export const PER_SEARCH = 12, LONGEST = 120;
/** Selling faster than this a week, a card fills a page by itself. */
export const FAST_A_WEEK = 20;
// "Select your card" lists and sealed boxes were a quarter of the first test's results.
const LISTS = " -choose -pick -select -singles", SEALED = " -sealed", SLABS = " -psa -cgc";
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

export { isLow };
/**
 * The printings a set's cheaper cards come in, past the ordinary one, each with
 * the words that ask eBay for it and the ones that keep the others off the page.
 * Prismatic Evolutions: every one has a Poke Ball pattern, only the Pokemon a Master Ball one.
 */
const REVERSE_PASS = { kind: "reverse", name: "reverse holo", ask: " reverse", without: " -ball" };
const POKE = { kind: "pokeball", name: "Poke Ball pattern", ask: " (ball,pokeball)", without: " -master" };
const MASTER = { kind: "masterball", name: "Master Ball pattern", ask: " (master,masterball)", without: "" };
// The Pokemon come first in a set's numbering, so `last` is where they stop.
const both = (last) => [POKE, { ...MASTER, of: (r) => Number(r.collector_number) <= last }];
const PATTERNS = Object.fromEntries(Object.entries(PATTERN_SETS).map(([set, last]) => [set, both(last)]));
// "151" alone is a number, and "Scarlet & Violet" is on cards from every set of the era.
const SAYS = { "151": "pokemon 151", "scarlet violet": "" };

/**
 * `cards` in groups, each with the one search that covers it. eBay reads (a,b,c)
 * as "any of these". `ask` and `without` are the printing's words.
 */
export function searchesFor(set, cards, { per = PER_SEARCH, kind = "plain", ask = "", without = "", sealed = true } = {}) {
  const total = setTotal(set), plain = String(set).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), words = SAYS[plain] ?? plain, out = [];
  // With no set name to go on, the number carries its total: 001/198.
  const say = (c) => (words ? c.collector_number : `${c.collector_number}/${String(total).padStart(3, "0")}`);
  let group = [];
  // The card numbered as the set's total: "217" is in every "/217" title, so it took the whole search. So is 151 in 151.
  const swallows = (c) => Boolean(words) && (Number(c.collector_number) === total || words.split(" ").some((w) => /^\d+$/.test(w) && Number(w) === Number(c.collector_number)));
  const end = (g) => without.split(" ").filter(Boolean).filter((w) => !g.some((c) => String(c.name).toLowerCase().includes(w.slice(1)))).map((w) => ` ${w}`).join("") + LISTS + (sealed ? SEALED : "") + (g.some((c) => Number(c.collector_number) > total) ? SLABS : "");
  const text = (g) => `${words}${ask} (${g.map(say).join(",")})${end(g)}`.trim();
  const put = (g, query) => out.push({ kind, cards: g, query });
  for (const c of cards.filter((x) => !swallows(x))) {
    if (group.length && (group.length >= per || text([...group, c]).length > LONGEST)) { put(group, text(group)); group = []; }
    group.push(c);
  }
  if (group.length) put(group, text(group));
  // By its own name instead, on its own.
  for (const c of cards.filter(swallows)) put([c], `${words}${ask} ${String(c.name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} ${c.collector_number}${end([c])}`.slice(0, LONGEST));
  return out;
}

/**
 * A whole set, by kind of card and not straight through the numbers: on the
 * first test one sale in five was an ordinary copy of a cheaper card, because
 * reverse holos and ex cards shared their page.
 *
 * `held` is what the daily tracker already has. A fast seller it has looked up
 * this week is left to it; one it hasn't is searched alone.
 */
export function passesFor(set, cards, { held = new Map(), now = Date.now() } = {}) {
  const low = cards.filter(isLow), high = cards.filter((c) => !isLow(c));
  const pace = (c) => Number(held.get(Number(c.cardmarket_id))?.sales_week) || 0;
  const fresh = (c) => { const h = held.get(Number(c.cardmarket_id)); return Boolean(h?.pence && h.uk_used >= 5 && now - Date.parse(h.looked_at) < 7 * 86400000); };
  const fast = high.filter((c) => pace(c) >= FAST_A_WEEK), left = fast.filter(fresh), rest = high.filter((c) => pace(c) < FAST_A_WEEK), total = setTotal(set);
  // Never a group across the set's total: only the far side leaves slabs out.
  const under = rest.filter((c) => Number(c.collector_number) <= total), over = rest.filter((c) => Number(c.collector_number) > total);
  const patterns = PATTERNS[String(set).toLowerCase()] || [];
  return {
    tracked: left,
    passes: [
      { name: "valuable cards", searches: [...fast.filter((c) => !fresh(c)).flatMap((c) => searchesFor(set, [c])), ...searchesFor(set, under), ...searchesFor(set, over)] },
      { name: "ordinary copies", searches: searchesFor(set, low, { without: " -reverse -ball", sealed: false }) },
      { name: "reverse holos", searches: searchesFor(set, low, { ...REVERSE_PASS, sealed: false }) },
      ...patterns.map((p) => ({ name: `${p.name}s`, searches: searchesFor(set, p.of ? low.filter(p.of) : low, { ...p, sealed: false }) }))
    ]
  };
}

/**
 * The "pick your card" lists, one search a kind (apps/public/lib/price-gauge.js).
 * Everything the other passes leave out, on purpose.
 */
export function gaugeSearches(set) {
  const plain = String(set).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), words = plain === "scarlet violet" ? "scarlet violet base" : SAYS[plain] ?? plain, lists = "(choose,pick,select,singles)";
  const kinds = [["plain", " (common,uncommon) -reverse -ball"], ["reverse", " reverse -ball"], ...(PATTERNS[String(set).toLowerCase()] ? [["pokeball", `${POKE.ask}${POKE.without}`]] : [])];
  return kinds.map(([kind, rest]) => ({ kind: "list", of: kind, cards: [], query: `${words} ${lists}${rest}` }));
}

/** Which set one of our shared searches was for, off its words, or null. A search for one card never has the brackets. */
export function setOfSearch(query) {
  const q = String(query || "").toLowerCase().replace(/^uk sellers only:\s*/, "").trim();
  if (!q.includes("(") || /\((?:choose|common)/.test(q)) return null;
  const said = ERA.map((set) => { const plain = set.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(); return { set, words: SAYS[plain] ?? plain }; });
  // "Scarlet & Violet" goes by its total instead of its name: (001/198,002/198).
  return said.find((x) => x.words && q.startsWith(`${x.words} `))?.set || (/\(\d{3}\/198\b/.test(q) ? "Scarlet & Violet" : null);
}

/** The Scarlet & Violet era, oldest first. */
export const ERA = SV_ERA;
export const VALUABLE = "valuable cards";
const DAY = 86400000;

/**
 * What to look up today, whole passes only: `todo` is [{ set, pass, searches }] in
 * the order the sets came out, `runs` the newest sweep_runs row of each. Never
 * looked up comes first, then whatever is most overdue. Valuable cards are due
 * weekly and the rest monthly; a pass with a search that failed is due in a week.
 */
export function dueSweeps(todo, runs, budget, now = Date.now()) {
  const last = new Map();
  for (const r of runs) { const k = `${r.set_name}|${r.pass}`; if (!last.has(k) || last.get(k).done_at < r.done_at) last.set(k, r); }
  const due = todo.map((t, i) => {
    const l = last.get(`${t.set}|${t.pass}`), days = t.pass === VALUABLE || l?.failed ? 6.7 : 29.7;
    return { ...t, i, over: l ? (now - Date.parse(l.done_at)) / DAY / days : Infinity };
  }).filter((t) => t.over >= 1 && t.searches > 0).sort((a, b) => (a.over === b.over ? a.i - b.i : b.over - a.over));
  const picked = [];
  let room = budget;
  for (const t of due) if (t.searches <= room) { picked.push(t); room -= t.searches; }
  return { picked, due: due.length };
}

/** A slow seller's price off every sale kept for it, when there are more of those than this look found. */
export function fromKept(pences) {
  const xs = [...pences].sort((a, b) => a - b), m = xs.length >> 1;
  return xs.length ? { pence: xs.length % 2 ? xs[m] : Math.round((xs[m - 1] + xs[m]) / 2), used: xs.length } : null;
}

/** Still short of a price and worth one: searched for one at a time, most valuable first. */
export function gapsIn(cards, { used, guide, tracked = [], min = 100, least = 5 }) {
  const skip = new Set(tracked.map((c) => c.cardmarket_id));
  return cards.filter((c) => !skip.has(c.cardmarket_id) && (used.get(c.cardmarket_id) || 0) < least && (guide.get(Number(c.cardmarket_id)) || 0) >= min)
    .sort((a, b) => guide.get(Number(b.cardmarket_id)) - guide.get(Number(a.cardmarket_id)) || a.cardmarket_id - b.cardmarket_id);
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PATTERN = /\((?:[^)]*\b(?:ball|energy|rocket|symbol|pattern)\b[^)]*)\)|\b(?:pok[eé]|love|friend|quick|dusk|great|ultra|master)\s*-?\s*ball\b|\benergy\s+(?:symbol|pattern|reverse)\b|\brocket\s+(?:symbol|pattern|reverse)\b/giu;
const REVERSE = /\brev(?:erse)?\b(?:[\s-]*(?:holo(?:foil)?|foil))?/giu, COSMOS = /\bcosmos?\b(?:\s*holo)?/giu;

/**
 * Which printing a title is of: plain, reverse, energy, cosmos, pokeball,
 * masterball, or ball for any other. A Master Ball pattern sells for many times
 * the Poke Ball one, so a title naming both is neither. The
 * card's own name goes first, or "Ultra Ball" is a ball pattern and "Prism
 * Energy" an energy one. `title` comes back without the printing's words, so the
 * pricing rules judge it as the card and not as "a different printing".
 */
export function printingOf(title, name) {
  const own = String(name || "").trim(), rest = own ? String(title).replace(new RegExp(esc(own).replace(/['’]/g, "['’]?"), "iu"), " \u0001 ") : String(title);
  const pattern = (rest.match(PATTERN) || []).join(" ");
  const kind = /ball\b/i.test(pattern) ? (/master/i.test(pattern) ? (/pok[eé]/i.test(pattern) ? "ball" : "masterball") : /pok[eé]/i.test(pattern) ? "pokeball" : "ball") : pattern ? "energy" : rest.search(COSMOS) >= 0 ? "cosmos" : rest.search(REVERSE) >= 0 ? "reverse" : "plain";
  return { kind, title: kind === "plain" ? String(title) : rest.replace(PATTERN, " ").replace(COSMOS, " ").replace(REVERSE, " ").replace("\u0001", own).replace(/\s+/g, " ").trim() };
}

const SHOP = /\b(?:stamp(?:ed)?|staff|pre[\s-]?release|promo(?:tional)?s?|sealed|exclusive|gamestop|eb games|best buy|pok[eé]mon cent(?:er|re)|jumbo|oversized|miscuts?|misprints?|error|inverted|play\s?sets?|professor program|play!?\s*pok[eé]mon|pok[eé]mon day|prize pack|swirls?|texture shift|damaged|art print|display mount|korean|lots?|others)\b|(?<![\/#\d])(?:[2-9]|[1-4]\d)[\s-]cards?\b|\+\s*\d+\s+cards?\b/iu;
/**
 * A shop's stamped copy, still in its wrapper, prints the same number and isn't any
 * printing we price: Lechonk 155/198 from the Pokemon Center read £9.71 as a
 * reverse holo. Nor is "5 Lechonk" one card. The card's own name goes first.
 */
export function anotherThing(title, name) {
  const own = esc(String(name || "").trim()).replace(/['’]/g, "['’]?");
  return SHOP.test(own ? String(title).replace(new RegExp(own, "iu"), " ") : String(title)) || (own !== "" && new RegExp(`(?:^|\\s)(?:x\\s?(?:[2-9]|1\\d|20)|(?:[2-9]|1\\d|20)\\s?x?)\\s+${own}`, "iu").test(String(title)));
}

/** The sales that print this card's number over its set's total, by printing. Each sale once. */
export function salesOf(card, total, sales) {
  const number = Number(card.number), seen = new Set(), out = {};
  for (const s of sales) {
    const at = [...String(s.title || "").matchAll(/(?<!\d)(\d{1,3})\s*\/\s*(\d{1,3})(?!\d)/g)];
    // Two different cards' numbers is a sale of both.
    if (!at.length || !at.every((m) => Number(m[1]) === number && Number(m[2]) === total)) continue;
    if (anotherThing(s.title, card.name)) continue;
    const id = `${s._source?.itemId}|${s._source?.endedAt}|${s.itemPricePence}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const p = printingOf(s.title, card.name);
    // An ordinary common has no foil, so a "holo" one is a shop's own: Honedge 131/182, £13 against 99p.
    if (p.kind === "plain" && /^(?:common|uncommon)$/i.test(card.rarity || "") && /(?<!non[\s-]?)\b(?:holo|foil)/i.test(s.title)) continue;
    (out[p.kind] ||= []).push({ ...s, title: p.title });
  }
  return out;
}

export default { PER_SEARCH, LONGEST, FAST_A_WEEK, cardsOf, isLow, searchesFor, passesFor, gaugeSearches, ERA, VALUABLE, setOfSearch, dueSweeps, fromKept, gapsIn, printingOf, anotherThing, salesOf };
