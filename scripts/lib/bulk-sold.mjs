/**
 * One eBay search shared by a dozen cards of a set, and the sales dealt back out
 * to the right card and printing. No network and no database, so the check can
 * run it. Reading a title wrong here files a sale under the wrong card, so
 * anything that isn't plain goes to nobody.
 */
import { setTotal } from "../../apps/public/lib/set-totals.js";
import { SV_ERA } from "../../apps/public/lib/strays.js";
import { PATTERN_SETS, isLow, printingsOf } from "../../apps/public/lib/printings.js";
import { GUIDE_SETS } from "./guide-sets.mjs";
import { printingOf } from "../../apps/public/lib/printing-of.js";

/** What one search holds, and the longest search /api/price takes. */
export const PER_SEARCH = 12, LONGEST = 120;
/** Selling faster than this a week, a card fills a page by itself. */
export const FAST_A_WEEK = 20;
/** A price this many days old is recent enough to leave a valuable card out of its set's weekly look. */
export const FRESH = 4;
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
const SAYS = { "151": "pokemon 151", "scarlet violet": "", "sword shield": "", "champion s path": "champions path", "pokémon go": "pokemon go",
  // Words a seller uses where the set's own name is hardly ever written out.
  "base set": "base", "base set 2": "base", "heartgold soulsilver": "(heartgold,hgss)", "team magma vs team aqua": "(magma,aqua)", "expedition base set": "expedition", "mega evolution": "(mega,me01)" };

/**
 * Every other English set, newest first: swept in full from FULL_FROM, when the
 * month's lookups have started again. Nobody had to lose theirs to pay for it.
 * A new set wants a line here (or in SV_ERA) and its total in set-totals.js.
 */
export const FULL_FROM = "2027-01-13";
/** Before reverse holos. They were printed in a 1st Edition too, which is another price. */
export const VINTAGE = ["Base Set", "Jungle", "Fossil", "Base Set 2", "Team Rocket", "Gym Heroes", "Gym Challenge", "Neo Genesis", "Neo Discovery", "Neo Revelation", "Neo Destiny"];
export const FULL_SETS = [...GUIDE_SETS, "Celebrations", "Double Crisis",
  "HeartGold & SoulSilver", "Unleashed", "Undaunted", "Triumphant", "Call of Legends", "Platinum", "Rising Rivals", "Supreme Victors", "Arceus",
  "Diamond & Pearl", "Mysterious Treasures", "Secret Wonders", "Great Encounters", "Majestic Dawn", "Legends Awakened", "Stormfront",
  "EX Ruby & Sapphire", "EX Sandstorm", "EX Dragon", "EX Team Magma vs Team Aqua", "EX Hidden Legends", "EX FireRed & LeafGreen", "EX Team Rocket Returns", "EX Deoxys", "EX Emerald", "EX Unseen Forces", "EX Delta Species", "EX Legend Maker", "EX Holon Phantoms", "EX Crystal Guardians", "EX Dragon Frontiers", "EX Power Keepers",
  "Legendary Collection", "Expedition Base Set", "Aquapolis", "Skyridge", ...VINTAGE];
// Every card in these is a holo, so the word says nothing.
const ALL_HOLO = ["30th Celebration", "Celebrations"];
// set-totals.js leaves these two out, because some of their cards print an old set's number.
const TOTALS = { "30th Celebration": 128, "Celebrations": 25, "HeartGold & SoulSilver": 123 };
export const totalOf = (set) => setTotal(set) || TOTALS[set] || null;
const plainly = (set) => String(set).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/**
 * Before Sword & Shield a card is 7/181 and not 007/181, and "7" is in too many
 * titles to search for. So these go by name, number and total. Tried on 1 January
 * 2027: of Jungle's first 30 cards, 29 had five sales or more that way, 16 by name
 * and bare number, and 9 by total alone, which brought back every set of 64.
 */
// Cardmarket writes 2 for some of these where the card says 002/202.
const THREE_DIGITS = new Set([...SV_ERA, ...GUIDE_SETS.slice(0, GUIDE_SETS.indexOf("Sun & Moon")), "Celebrations"]);
// An era's own name is on every set of its era, so its first set needs its total too.
const FRACTION = (set) => !THREE_DIGITS.has(set) || ["Scarlet & Violet", "Mega Evolution", "Sword & Shield"].includes(set);
/** What a search calls the set, or nothing where its total says it. */
const wordsOf = (set) => { const plain = plainly(set).replace(/^ex /, ""); return SAYS[plain] ?? plain; };
/** A cheap rarity that isn't a cheap card, as Base Set's holos: looked up weekly with the valuable ones. */
export const WORTH = 2000;

/**
 * `cards` in groups, each with the one search that covers it. eBay reads (a,b,c)
 * as "any of these". `ask` and `without` are the printing's words.
 */
export function searchesFor(set, cards, { per = PER_SEARCH, kind = "plain", ask = "", without = "", sealed = true } = {}) {
  const total = totalOf(set), words = wordsOf(set), out = [];
  // With no set name to go on, the number carries its total: 001/198.
  const num = (c) => String(c.collector_number).trim().padStart(THREE_DIGITS.has(set) ? 3 : 1, "0"), by = FRACTION(set), named = words === plainly(set).replace(/^ex /, "");
  // 101 and up says enough beside the name, and is half the length.
  const say = (c) => (!by || (named && Number(c.collector_number) > 100 && Number(c.collector_number) !== total) ? num(c) : `${num(c)}/${String(total).padStart(THREE_DIGITS.has(set) ? 3 : 1, "0")}`);
  let group = [];
  // The card numbered as the set's total: "217" is in every "/217" title, so it took the whole search. So is 151 in 151.
  const swallows = (c) => !by && (Number(c.collector_number) === total || words.split(" ").some((w) => /^\d+$/.test(w) && Number(w) === Number(c.collector_number)));
  const end = (g) => without.split(" ").filter(Boolean).filter((w) => !g.some((c) => String(c.name).toLowerCase().includes(w.slice(1)))).map((w) => ` ${w}`).join("") + LISTS + (sealed ? SEALED : "") + (g.some((c) => Number(c.collector_number) > total) ? SLABS : "");
  const text = (g) => `${`${words}${ask}`.trim()} (${g.map(say).join(",")})${end(g)}`.trim();
  const put = (g, query) => out.push({ kind, cards: g, query });
  for (const c of cards.filter((x) => !swallows(x))) {
    if (group.length && (group.length >= per || text([...group, c]).length > LONGEST)) { put(group, text(group)); group = []; }
    group.push(c);
  }
  if (group.length) put(group, text(group));
  // By its own name instead, on its own.
  for (const c of cards.filter(swallows)) put([c], `${words}${ask} ${String(c.name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} ${num(c)}${end([c])}`.slice(0, LONGEST));
  return out;
}

/**
 * A whole set, by kind of card and not straight through the numbers: on the
 * first test one sale in five was an ordinary copy of a cheaper card, because
 * reverse holos and ex cards shared their page.
 *
 * `held` is what we already hold of each card: the tracker's look, or a visitor's.
 * A valuable card with a good price from the last few days is left out, and a fast
 * seller for the whole week; a fast one that is due is searched alone. `guide` is
 * Cardmarket's average, for the sets where a cheap rarity can be worth plenty.
 */
export function passesFor(set, cards, { held = new Map(), guide = new Map(), now = Date.now() } = {}) {
  const every = FULL_SETS.includes(set), worth = (c) => every && isLow(c) && (guide.get(Number(c.cardmarket_id)) || 0) >= WORTH;
  const low = cards.filter(isLow), high = cards.filter((c) => !isLow(c)), cheap = low.filter((c) => !worth(c));
  const pace = (c) => Number(held.get(Number(c.cardmarket_id))?.sales_week) || 0;
  const fresh = (c) => { const h = held.get(Number(c.cardmarket_id)); return Boolean(h?.pence && h.uk_used >= 5 && now - Date.parse(h.looked_at) < (pace(c) >= FAST_A_WEEK ? 7 : FRESH) * 86400000); };
  const fast = high.filter((c) => pace(c) >= FAST_A_WEEK), left = [...high, ...low.filter(worth)].filter(fresh), rest = high.filter((c) => pace(c) < FAST_A_WEEK && !fresh(c)), total = totalOf(set);
  // Never a group across the set's total: only the far side leaves slabs out.
  const under = rest.filter((c) => Number(c.collector_number) <= total), over = rest.filter((c) => Number(c.collector_number) > total);
  const patterns = PATTERNS[String(set).toLowerCase()] || [], ordinary = { without: " -reverse -ball", sealed: false };
  return {
    tracked: left,
    passes: [
      { name: "valuable cards", searches: [...fast.filter((c) => !fresh(c)).flatMap((c) => searchesFor(set, [c])), ...searchesFor(set, under), ...searchesFor(set, over), ...searchesFor(set, low.filter((c) => worth(c) && !fresh(c)), ordinary)] },
      { name: "ordinary copies", searches: searchesFor(set, cheap, ordinary) },
      ...(printingsOf(set, { rarity: "Common", number: "1" }).includes("reverse") ? [{ name: "reverse holos", searches: searchesFor(set, low, { ...REVERSE_PASS, sealed: false }) }] : []),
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
  if (!/\(\d/.test(q)) return null;
  const total = Number(/\(\d{1,3}\/(\d{2,3})\b/.exec(q)?.[1]) || null;
  // Longest name first, or Dragon Frontiers is Dragon.
  return [...ERA, ...FULL_SETS].sort((a, b) => wordsOf(b).length - wordsOf(a).length).find((set) => (total ? total === totalOf(set) : wordsOf(set)) && (wordsOf(set) ? q.startsWith(`${wordsOf(set)} `) : /^(?:reverse )?\(/.test(q))) || null;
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
 * Valuable cards go first, up to VALUABLE_SHARE of the day while the rest wait, so
 * neither can hold the other up.
 */
export const VALUABLE_SHARE = 0.6;
export function dueSweeps(todo, runs, budget, now = Date.now()) {
  const last = new Map();
  for (const r of runs) { const k = `${r.set_name}|${r.pass}`; if (!last.has(k) || last.get(k).done_at < r.done_at) last.set(k, r); }
  const due = todo.map((t, i) => {
    const l = last.get(`${t.set}|${t.pass}`), days = t.pass === VALUABLE || l?.failed ? 6.7 : 29.7;
    return { ...t, i, over: l ? (now - Date.parse(l.done_at)) / DAY / days : Infinity };
  }).filter((t) => t.over >= 1 && t.searches > 0).sort((a, b) => (a.over === b.over ? a.i - b.i : b.over - a.over));
  const picked = [], first = due.filter((t) => t.pass === VALUABLE), others = due.filter((t) => t.pass !== VALUABLE);
  let room = budget;
  const fill = (list, most) => { for (const t of list) if (!picked.includes(t) && t.searches <= Math.min(room, most)) { picked.push(t); room -= t.searches; most -= t.searches; } };
  fill(first, budget * VALUABLE_SHARE); fill(others, budget); fill(first, budget);
  return { picked, due: due.length };
}

/**
 * The same price for the card's own row (sold_cards), so set pages, rankings and
 * charts get it and the tracker needn't pay for it again. Only where we already
 * keep that card, its price there is no longer recent, and there are five UK sales.
 * Two prices far apart is a question, so the tracker looks that card up by itself.
 * Nothing before 2002: a card's own search counts its 1st Editions and ours don't.
 */
export function handOn(kept, found, set, now = Date.now()) {
  if (!kept?.looked_at || VINTAGE.includes(set) || !(found?.pence > 0) || !(found.used >= 5) || now - Date.parse(kept.looked_at) < FRESH * DAY) return null;
  if (kept.uk_pence > 0 && Math.abs(Math.log(found.pence / kept.uk_pence)) > Math.log(1.5)) return null;
  // Down as last night: the tracker counts today's as lookups it has made.
  const looked_at = new Date(Math.floor(now / DAY) * DAY - 1000).toISOString();
  return { id: Number(kept.id), q: kept.q, pence: found.pence, used: found.used, uk_pence: found.pence, uk_used: found.used, looked_at };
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
export { printingOf };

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
    // Its own price, and not the ordinary copy's.
    if (VINTAGE.includes(card.set) && /\b(?:1st|first)\b|\bshadowless\b/i.test(s.title)) continue;
    const id = `${s._source?.itemId}|${s._source?.endedAt}|${s.itemPricePence}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const p = printingOf(s.title, card.name);
    // An ordinary common has no foil, so a "holo" one is a shop's own: Honedge 131/182, £13 against 99p.
    if (p.kind === "plain" && !ALL_HOLO.includes(card.set) && /^(?:common|uncommon)$/i.test(card.rarity || "") && /(?<!non[\s-]?)\b(?:holo|foil)/i.test(s.title)) continue;
    (out[p.kind] ||= []).push({ ...s, title: p.title });
  }
  return out;
}

export default { PER_SEARCH, LONGEST, FAST_A_WEEK, cardsOf, isLow, searchesFor, passesFor, gaugeSearches, ERA, VALUABLE, setOfSearch, dueSweeps, fromKept, gapsIn, printingOf, anotherThing, salesOf };
