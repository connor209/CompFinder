/**
 * The rules behind scripts/build-post-items.mjs: what a sealed product is,
 * which language it is in, which set it belongs to, and which picture is of
 * it. Pure, tested by scripts/check-postitems.mjs.
 *
 * Three catalogues meet here. Cardmarket has the prices, card_catalog has the
 * set names and collector numbers, TCGplayer has the pictures. Every match is
 * refused unless both sides agree: a missing picture is a gap, a wrong one is
 * a post showing somebody the wrong product.
 */
import { numKey, nameKey, nameAgrees } from "./card-images.mjs";

const plain = (s) => String(s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘`]/g, "'").toLowerCase();
export const words = (s) => plain(s).replace(/&/g, " and ").replace(/'/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// ---------------------------------------------------------------------------
// Sealed: what it is

/** Cardmarket's sealed categories. Coins, lots and their full-set bundles aren't here. */
export const SEALED_CATEGORIES = { 52: "booster", 53: "booster-box", 54: "deck", 1013: "deck", 1014: "tin", 1015: "box-set", 1016: "elite-trainer-box", 1083: "blister" };

/** Trade packaging, empties and bits of a product rather than the product. */
const NOT_SEALED = /\bcase\b(?! file)|\bdisplay\b(?!er)|\bempty\b|\bcoin\b(?!.*\b(?:box|collection|chest)\b)|\bcombo\b|\bbundle of\b|\bset of \d|\b\d+ set collection\b|\b\d+-pack mini tins\b|\bfull set\b|\bmain set\b|\bplaymat\b|\beraser\b(?!.*blister)|\bpencil case\b|\bpromos$|\bonly\b/i;

/** Our key for a Cardmarket sealed product, or null when it isn't one to show. */
export function sealedType(name, category) {
  const base = SEALED_CATEGORIES[category];
  if (!base || NOT_SEALED.test(name)) return null;
  if (/elite trainer box/i.test(name)) return "elite-trainer-box";
  if (/trick or trade/i.test(name)) return "other";
  if (/booster bundle/i.test(name)) return "booster-bundle";
  if (base === "booster") {
    // Three-card samplers and promo packs aren't what "booster packs" means.
    return /\bbooster\b/i.test(name) && !/\(\d cards\)|promo|dollar tree|sampling|mcdonald/i.test(name) ? "booster" : "other";
  }
  if (base === "booster-box") return /\bbooster box\b|\bbooster display\b/i.test(name) && !/promo/i.test(name) ? "booster-box" : "other";
  return base;
}

/** "en", "ja", "other" for a language we don't show, or null when the name doesn't say. */
export function sealedLang(name) {
  if (/chinese|\bs-?ch\b|korean|indonesian|\bthai\b|\bid\/th\b|taiwan|hong kong|\bphilippine|^(?:151C|C(?:S|SM|SV|BB|ME|M)[\w.]*C)\b/i.test(name)) return "other";
  if (/german|french|italian|spanish|portuguese|dutch|polish|russian/i.test(name)) return "other";
  if (/\bFR\b(?= Booster|$)/.test(name)) return "other";
  // World Championship decks and Prize Packs are printed in English, whoever's deck it was.
  if (/^WCD \d{4}\b|^Play! Pok|^World Championships \d{4}/i.test(name)) return "en";
  if (/\bJP\b|japanese/i.test(name)) return "ja";
  // Sold only in Japan, though Cardmarket shelves them with English tins and boxes.
  return JAPAN_ONLY.test(name) ? "ja" : null;
}
const JAPAN_ONLY = /^pok[eé]mon card 151\b|poncho-wearing|\bpretend\b.*pikachu|pikachu special box$|pok[eé]mon center (?:tokyo|yokohama|osaka|kyoto|kanazawa|shibuya|dx)|yu nagaba|(?:kanazawa|shibuya|yokohama) opening|expansion pack|expansion sheet|high-class deck|gym promo|card gym|movie commemoration|constructed (?:standard|starter) deck|half deck|premium trainer box|quick construction pack|\bcity gym\b/i;

/** The set a group of sealed products is from, read off "X Booster Box" and "X Booster". */
export function setFromSealed(names) {
  const votes = new Map();
  for (const n of names) {
    if (/\bcase$/i.test(n)) continue;
    const box = /^(.+?)(?: JP)? (?:Sleeved )?(?:Booster|Pokémon Center Elite Trainer Box|Elite Trainer Box)\b/.exec(n), m = box || /^([^:]+): /.exec(n);
    if (!m) continue;
    const set = m[1].replace(/ JP$/, "").replace(/ (?:Enhanced Expansion Pack)$/, "").trim();
    votes.set(set, (votes.get(set) || 0) + (/ Booster( Box)?$/.test(n) ? 100 : box ? 10 : 1));
  }
  const best = [...votes].sort((a, b) => b[1] - a[1])[0];
  return best && (best[1] >= 2) ? best[0] : null;
}

/** As shown: the language is its own field, so "JP" comes out of the name. */
export const sealedName = (name) => String(name).replace(/""/g, '"').replace(/\s+JP\b/, "").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------------------
// Prices

const pos = (v) => (v != null && Number(v) > 0 ? Number(v) : null);

/**
 * The guide figure in euros for sealed and Japanese products, or why not.
 * `spread` is how far under the figure the cheapest copy may be: 8x for a card,
 * where that copy may be a played one, and 4x for sealed, where it can't.
 *
 * Most sealed products sell too rarely to have a weekly average, so what is
 * left is `trend`, which can sit untouched for a year. It is only believed
 * while the cheapest copy on sale is in the same region. A weekly average is
 * one or two sales on something this thin, so it has to agree with the trend
 * within a factor of two and a half, or the trend is used.
 */
export function guidePrice(row, spread = 8) {
  const a7 = pos(row?.avg7), a30 = pos(row?.avg30), trend = pos(row?.trend), low = pos(row?.low), avg = pos(row?.avg);
  let eur = a7 || trend || a30;
  if (!eur) return { eur: null, why: "no price" };
  if (a7 && trend && (a7 > trend * 2.5 || a7 < trend / 2.5)) eur = trend;
  const sold = !!(a7 || a30);
  if (low && eur > low * spread) return { eur: null, why: `${sold ? "price" : "old trend"} is over ${spread}x the cheapest on sale` };
  if (!sold && avg && avg === low && avg === trend) return { eur: null, why: "one seller's asking price and nothing else" };
  if (low && !sold && eur < low / 4) return { eur: null, why: "old trend is under a quarter of the cheapest on sale" };
  // 9999 and 99999 are what people type when it isn't really for sale.
  if (!low && !sold && !(avg && !/^9{4,}(\.9+)?$/.test(String(avg)) && eur < avg * 2.5 && eur > avg / 2.5)) return { eur: null, why: "none on sale to check an old trend against" };
  return { eur, why: null };
}

/**
 * Did a sealed product's price move? Cardmarket publishes no weekly average
 * for sealed, so judgeMove() would refuse every one. The trend stands in, and
 * because a sealed box has no condition, the cheapest one on sale has to have
 * come at least a quarter of the way with it. An unchanged trend is a product
 * nobody bought, not a steady one.
 */
export function sealedMove(now, then) {
  const t = pos(now?.trend), was = pos(then?.trend), low = pos(now?.low), lowWas = pos(then?.low);
  if (!t || !was || !low || !lowWas || t === was) return null;
  const pct = t / was - 1;
  if (low < Math.max(t, was) * 0.3 || low > Math.min(t, was) * 3) return null;
  if (Math.abs(pct) >= 0.05 && (low / lowWas - 1) / pct < 0.25) return null;
  return Math.abs(pct) > 1.5 ? null : pct;
}

// ---------------------------------------------------------------------------
// Cards

/** TCGplayer's card type in our four words. */
export function cardType(type, name = "") {
  const t = String(type || "").toLowerCase();
  if (/supporter/.test(t)) return "supporter";
  if (/energy/.test(t)) return "energy";
  if (/trainer|item|stadium|tool/.test(t)) return "trainer";
  if (/grass|fire|water|lightning|psychic|fighting|darkness|metal|fairy|dragon|colorless/.test(t)) return "pokemon";
  if (/\benergy$/i.test(name.replace(/\s*[([].*$/, ""))) return "energy";
  return null;
}

/**
 * The words that make a printing its own product. Two cards at one number
 * have to agree on these. Everything else TCGplayer brackets, "(Full Art)" or
 * "(Secret)", only describes the card that number already is.
 */
const VARIANTS = [
  [/master ?ball/, "master ball"], [/poke ?ball/, "poke ball"],
  [/(quick|love|friend|dusk|great|ultra|premier|luxury) ball/, (m) => `${m[1]} ball`],
  [/energy symbol/, "energy symbol"], [/team rocket pattern/, "rocket pattern"],
  [/reverse|mirror/, "reverse"], [/non.?holo/, "non holo"], [/cosmos/, "cosmos"], [/cracked ice/, "cracked ice"],
  [/confetti|sheen|tinsel|glitter|galaxy/, (m) => m[0]],
  [/pre-?release/, "prerelease"], [/\bstaff\b/, "staff"], [/stamp/, "stamped"], [/1st edition|first edition/, "1st"],
  [/shadowless/, "shadowless"], [/no rarity/, "no rarity"], [/jumbo|oversized/, "jumbo"], [/error|misprint/, "error"],
  [/championship|winner|\bplace\b|finalist|\btop \d|league|challenge|\bcup\b|\bgym\b/, "event"],
  [/exclusive|promo\b|toys r us|gamestop|build.a.bear|general mills|holiday calendar|prize pack|box topper|world|play! pokemon|battle day/, "promo"],
  [/no e-?reader|\bclb\b|\bclc\b|\bclv\b|\bcll\b|metal card|gold metal|deck exclusive|\d+th (?:celebration|anniversary)/, "special"]
];
export function variantOf(name) {
  const asides = [...plain(name).matchAll(/[([]([^)\]]*)[)\]]/g)].map((m) => m[1]);
  const out = new Set();
  for (const a of asides) for (const [re, as] of VARIANTS) {
    const m = re.exec(a);
    if (m) out.add(typeof as === "function" ? as(m) : as);
  }
  return [...out].sort().join("+");
}

/** "Pikachu ex - 025/165 (Full Art)" → "Pikachu ex". */
export const cardBase = (name) => String(name || "").replace(/^M ?(?=[A-Z][a-z])/, "Mega ").replace(/\s*\[[^\]]{2,}\]/g, "").replace(/(\s*\([^)]*\))+\s*$/, "")
  .replace(/\s+-\s*[A-Za-z-]*\d+[a-z]?(?:\/[\w-]+)?\s*$/, "").replace(/(\s*\([^)]*\))+\s*$/, "").replace(/\s+[A-Z]*\d+\/\d+\s*$/, "").trim();
/**
 * A collector number as both sides write it. Cardmarket puts the set in front
 * where a product mixes sets ("FST 157" in a Prize Pack), pads "119a", and
 * numbers the 28 Unown "A-28".
 */
export function numberOf(n) {
  const s = String(n || "").trim(), m = /^([A-Z][A-Z0-9]{1,5}) (?=\S*\d)(.+)$/.exec(s);
  const unown = /^([A-Z]|XM|QM)[-/]28$/.exec(s) || /^([A-Z!?])\/28$/.exec(s);
  if (unown) return { code: null, key: { XM: "!", QM: "?" }[unown[1]] || unown[1].toLowerCase() };
  return { code: m ? m[1] : null, key: numKey((m ? m[2] : s).split("/")[0]).replace(/^0+(?=\d+[a-z]$)/, "") };
}
const agree = (a, b) => sameName(a, b) || (/ - /.test(a) && sameName(a.split(" - ")[0], b));
const sameName = (a, b) => nameAgrees(cardBase(a), cardBase(b)) || nameKey(cardBase(a).replace(/é/g, "e")) === nameKey(cardBase(b).replace(/é/g, "e"));

/** A set's products by number, for matchProduct(). */
export function indexProducts(products) {
  const by = new Map(), digits = new Map(), names = new Map();
  const put = (m, k, p) => { if (k) (m.get(k) || m.set(k, []).get(k)).push(p); };
  for (const p of products || []) {
    if (p.sealed || /^code card/i.test(p.name)) continue;
    const { key } = numberOf(p.number);
    put(by, key, p);
    put(digits, key.replace(/^[a-z]+/, ""), p);
    put(names, nameKey(cardBase(p.name)), p);
  }
  return { by, digits, names };
}

/**
 * The one product that is this card, by number with the name as a guard.
 * { product, why }. Without a number (the oldest Japanese sets print none) the
 * name has to be the only one of its kind in the set.
 */
export function matchProduct(card, index) {
  const { key, code } = numberOf(card.number);
  let found;
  if (key) {
    found = index.by.get(key);
    // Promos are SWSH001 there and 001 here. Only where the digits say one card.
    if (!found && /^\d/.test(key)) {
      const d = index.digits.get(key) || [];
      if (new Set(d.map((p) => p.number)).size === 1) found = d;
    }
  } else found = index.names.get(nameKey(cardBase(card.name)));
  if (!found?.length) return { product: null, why: "not in their set" };
  // Where the number names its set, that set's card count has to be on theirs too.
  const total = code && index.totals?.get(code);
  if (total) found = found.filter((p) => !/\/\d+$/.test(p.number || "") || total.has(p.number.split("/")[1]));
  if (!found.length) return { product: null, why: "that number in another set" };
  const same = found.filter((p) => agree(card.name, p.name));
  if (!same.length) return { product: null, why: "name clash", theirs: found[0].name };
  const v = variantOf(card.name);
  const fits = same.filter((p) => variantOf(p.name) === v);
  // One World Championship card is in several players' decks, and any of them is it.
  if (fits.length === 1 || (fits.length && index.any)) return { product: fits[0], why: null };
  return { product: null, why: fits.length ? "several at that number" : "a different printing", type: same[0].type, theirs: same[0].name };
}

// ---------------------------------------------------------------------------
// Sets

const SET_ALIAS = new Map(Object.entries({
  "pokemon card 151": "151", "scarlet and violet 151": "151",
  "scarlet and violet base set": "scarlet and violet", "sword and shield base set": "sword and shield",
  "sm base set": "sun and moon", "xy base set": "xy", "terastal festival ex": "terastal fest ex", "expedition base set": "expedition",
  "sv black star promos": "scarlet and violet promo cards", "svp black star promos": "scarlet and violet promo cards",
  "swsh black star promos": "sword and shield promo cards", "sm black star promos": "sm promos", "xy black star promos": "xy promos",
  "bw black star promos": "black and white promos", "dp black star promos": "diamond and pearl promos",
  "hgss black star promos": "hgss promos", "nintendo black star promos": "nintendo promos", "wizards black star promos": "wotc promo",
  "mep black star promos": "mega evolution promo", "me black star promos": "mega evolution promo",
  "best of game cards promos": "best of promos", "pikachu world collection": "pikachu world collection promos", "professor program": "professor program promos",
  "poke card creator pack": "kids wb promos", "southeast asia promos": "southeast asia exclusives",
  "pokemon card web": "pokemon web", "pokemon card vs": "pokemon vs", "play promos": "play promotional cards",
  "expansion pack 20th anniversary": "20th anniversary", "the glory of team rocket": "glory of team rocket"
}));

/** A set name with the bookkeeping off: "ME06: Delta Reign", "SM - Lost Thunder", "Delta Reign". */
export function setKey(name) {
  let t = String(name || "").replace(/^(?:SV|SWSH|SM|XY|ME|BW|M|S|DP|Pt|PtM|HS|L|CP|sm|m|s)[\w+-]*\s*(?::| - )\s*/, "")
    .replace(/^(?:High Class Pack|Expansion Pack):\s*/i, "").replace(/\s*\(Japanese\)$/i, "").replace(/\s+JP$/, "");
  t = words(t).replace(/^ex (?=\w)/, "").replace(/ (?:enhanced expansion pack|expansion pack)$/, "");
  if (/^play pokemon prize pack series /.test(t)) return "prize pack series cards";
  if (/^pokemon trading card game classic /.test(t)) return "trading card game classic";
  return SET_ALIAS.get(t) || t;
}
const codeOf = (g) => words(/^([A-Za-z][\w+-]*):/.exec(g.name)?.[1] || g.code).replace(/ /g, "");

/** Sets TCGplayer splits off and Cardmarket keeps inside the parent. */
export const SUBSET = /[:\s]+(?:Trainer Gallery|Galarian Gallery|Shiny Vault|Classic Collection|Radiant Collection)$/i;

/**
 * Which of their sets one Cardmarket set is. `exp` is { name, code, lang,
 * cards: [{ number, name }] }, `groups` theirs with `.index` when their cards
 * have been read. Returns { group, all } or null.
 *
 * The name or the code proposes and the cards decide: "Black Bolt" is a set in
 * both languages and "Forbidden Light" two different ones. A set with no name
 * we know can still be found by its cards alone, if nearly all of them agree.
 */
export function matchGroup(exp, groups) {
  const key = setKey(exp.name), code = words(exp.code).replace(/ /g, "");
  const cards = (exp.cards || []).slice(0, 400).map((c) => ({ name: c.name, num: numberOf(c.number).key, key: nameKey(cardBase(c.name)) }));
  const distinct = new Set(cards.map((c) => c.key)).size;
  const best = [];
  for (const g of groups) {
    if (exp.lang && g.lang !== exp.lang) continue;
    const named = !!key && setKey(g.name) === key;
    const coded = exp.lang === "ja" && !!code && codeOf(g) === code;
    if (!g.index) { if (named) best.push({ g, score: 2 }); continue; }
    if (!cards.length) { if (named) best.push({ g, score: 1 }); continue; }
    // The cheap test first: this runs for every pair of sets there is.
    const known = cards.filter((c) => g.index.names.has(c.key)).length / cards.length;
    if (!named && !coded && known < 0.6) continue;
    const has = (c, x) => {
      if (!c.num) return x.index.names.has(c.key);
      const at = x.index.by.get(c.num) || (/^\d/.test(c.num) && x.index.digits.get(c.num)) || [];
      return at.some((p) => agree(c.name, p.name));
    };
    // With the sets split off it: Shining Fates is 73 cards, and its vault 122.
    const family = named ? [g, ...subsetsOf(g, groups).filter((x) => x.index)] : [g];
    const hit = cards.filter((c) => family.some((x) => has(c, x))).length;
    const share = hit / cards.length;
    const back = Math.min(1, distinct / Math.max(1, g.index.names.size));
    if (named || coded ? share >= 0.5 : cards.length >= 8 && share >= 0.85 && back >= 0.6) best.push({ g, score: share * Math.sqrt(back) + (named ? 0.5 : 0) + (coded ? 0.3 : 0) });
  }
  best.sort((a, b) => b.score - a.score);
  // Cardmarket marks the Japanese one "JP" when both languages use a name, so
  // an unmarked "Forbidden Light" is the English set.
  if (!exp.lang && key && !JAPAN_ONLY.test(exp.name)) {
    const en = best.find((b) => b.g.lang === "en" && setKey(b.g.name) === key);
    if (en) best.splice(0, best.length, en);
  }
  if (!best.length || (best[1] && best[1].g !== best[0].g && Math.abs(best[0].score - best[1].score) < 0.001)) return null;
  const group = best[0].g;
  return { group, all: [group, ...subsetsOf(group, groups)] };
}
const subsetsOf = (group, groups) => groups.filter((g) => g.lang === group.lang && g !== group && SUBSET.test(g.name) && setKey(g.name.replace(SUBSET, "")) === setKey(group.name));

/**
 * Where TCGplayer cuts up what Cardmarket keeps whole, and the other way
 * round. `as` writes their number the way ours does.
 */
const MERGED = [
  ["Gift Box Mew • Lucario", [[/^Gift Box Mew - Lucario \(Pokemon Star\)/, "P"], [/^Gift Box Mew - Lucario \(Mew /, "M"], [/^Gift Box Mew - Lucario \(Mightyena /, "M"], [/^Gift Box Mew - Lucario \(Mightyena /, "Y"],
    [/^Gift Box Mew - Lucario \(Crawdaunt /, "C"], [/^Gift Box Mew - Lucario \(Lucario /, "L"]], (n, l) => n + l],
  ["Gift Box Emerald", [[/^Emerald Gift Box \(Rayquaza\)/, "R"], [/^Emerald Gift Box \(Deoxys\)/, "D"]], (n, l) => l + n],
  ["Quick Construction Packs", [["Fighting", "F"], ["Fire", "R"], ["Grass", "G"], ["Lightning", "L"], ["Psychic", "P"], ["Water", "W"]].map(([t, l]) => [new RegExp(`^${t} Quick Construction`), l]), (n, l) => l + n],
  ["Expansion Sheet", [[/^Vending Machine cards Series/, ""]], (n) => n]
];
export function arrangeGroups(groups) {
  const out = [...groups];
  const add = (from, name, products, more = {}) => out.push({ ...from, id: `${from.id}:${name}`, name, code: "", released: more.released ?? from.released, products: [], index: { ...indexProducts(products), ...more.index } });
  for (const [name, parts, as] of MERGED) {
    const found = parts.flatMap(([re, letter]) => groups.filter((g) => g.lang === "ja" && g.index && re.test(g.name)).map((g) => ({ g, letter })));
    if (found.length) add(found[0].g, name, found.flatMap(({ g, letter }) => g.products.filter((p) => !p.sealed || !letter).map((p) => ({ ...p, sealed: false, number: p.number ? as(p.number.split("/")[0], letter) : null }))));
  }
  const worlds = groups.find((g) => g.lang === "en" && g.index && g.name === "World Championship Decks");
  for (const [year, products] of Map.groupBy(worlds?.products || [], (p) => / - ((?:19|20)\d\d) \(/.exec(p.name)?.[1])) {
    if (year) add(worlds, `WCD ${year}`, products.map((p) => ({ ...p, name: p.name.replace(/ - (?:19|20)\d\d \([^)]*\)/, "") })), { released: `${year}-08-01`, index: { any: true } });
  }
  // How many cards each English set says it has, by the code on the card.
  const totals = new Map();
  for (const g of groups) if (g.lang === "en" && g.index && g.code) {
    const n = Map.groupBy(g.products.filter((p) => /\/\d+$/.test(p.number || "")), (p) => p.number.split("/")[1]);
    if (n.size) totals.set(g.code, new Set([...totals.get(g.code) || [], ...n.keys()]));
  }
  for (const g of out) if (g.index) g.index.totals = totals;
  return out;
}

/** A card's picture, through every set of theirs that could hold it. */
export function findProduct(card, set, groups = []) {
  const all = [...set?.match?.all || []];
  // "119a" is a printing they file on its own.
  if (/\d[a-c]$/.test(card.number || "") && set?.lang === "en") all.push(...groups.filter((g) => g.lang === "en" && g.name === "Alternate Art Promos"));
  if (!all.length) return { product: null, why: "no set" };
  // Celebrations' metal cards share a name and number with the card ones.
  if (numberOf(card.number).code && /^Celebrations$/.test(set.name) && set.cards.filter((c) => c.number === card.number && c.name === card.name).length > 1) return { product: null, why: "two of ours at that number" };
  let last;
  for (const g of all) {
    if (!g.index) continue;
    const m = matchProduct(card, g.index);
    if (m.product) return { ...m, group: g };
    if (!last || last.why === "not in their set") last = m;
  }
  return last || { product: null, why: "set unread" };
}

// ---------------------------------------------------------------------------
// Sealed: which picture

const NUMBER_WORDS = { one: "1", single: "1", two: "2", three: "3", four: "4", five: "5", six: "6" };

/** { core, aside } word sets: aside is what they put in brackets or quotes, usually which design. */
export function sealedWords(name, set = "") {
  let t = plain(sealedName(name)).replace(/\(18 boosters\)/, " half ").replace(/\((?:us version|exclusive)\)/g, " ")
    .replace(/[([](?:revised )?unlimited(?: edition)?[)\]]/g, " ");
  const asides = [];
  t = t.replace(/[([]([^)\]]*)[)\]]|"([^"]*)"/g, (_, a, b) => { asides.push(a ?? b); return " "; });
  const setWords = words(set), key = setKey(set);
  const cut = (s) => {
    let w = ` ${words(s)} `;
    for (const phrase of [key && `ex ${key}`, setWords, key]) if (phrase) w = w.replace(` ${phrase} `, " ");
    w = w.replace(/ three pack | 3 pack /, " 3pack ").replace(/ (\w+) pack (?=blister)/, (_, n) => ` ${NUMBER_WORDS[n] || n}pack `)
      .replace(/ single blister /, " 1pack blister ").replace(/ booster packs? /, " booster ").replace(/ build and battle stadium box /, " build and battle stadium ")
      .replace(/ gym box set /, " gym box ").replace(/ prerelease (?:pack|kit) /, " prerelease ").replace(/ collectors? chest(?: tin)? /, " collector chest ");
    return w.split(" ").filter((x) => x && !["pokemon", "tcg", "the", "with", "and", "xy", "sm", "swsh", "sv"].includes(x)).map((x) => x.replace(/^(tin|box|deck|kit)s$/, "$1"));
  };
  return { core: new Set(cut(t)), aside: new Set(asides.flatMap(cut)), asides };
}
const same = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const union = (a, b) => new Set([...a, ...b]);

/** "[LUJF]" is Cardmarket for the four Pokémon on the box. */
const initials = (w) => w.map((x) => x[0]).sort().join("");

/**
 * The one product that is this box. `list` is their sealed products, `set` the
 * set both belong to ("" when looking through everything).
 */
export function matchSealed(name, set, list) {
  const mine = sealedWords(name, set), all = union(mine.core, mine.aside);
  const theirs = list.filter((p) => !/\bcase\b|\bdisplay\b|\[set of|art bundle/i.test(p.name)).map((p) => ({ p, w: sealedWords(p.name, set) }));
  const only = (xs) => (new Set(xs.map((x) => x.p.id)).size === 1 ? xs[0].p : null);

  const exact = theirs.filter(({ w }) => same(union(w.core, w.aside), all));
  if (exact.length) return only(exact);

  const code = mine.asides.length === 1 && /^[a-z]{3,5}$/.test(mine.asides[0].trim()) ? mine.asides[0].trim() : null;
  if (code) {
    const hit = theirs.filter(({ w }) => same(w.core, mine.core) && w.aside.size === code.length && initials([...w.aside]) === [...code].sort().join(""));
    if (hit.length) return only(hit);
  }
  // Theirs names more of what is on it: "Mini Tin [Arcanine & Omanyte]" is our
  // "Arcanine Mini Tin". Our words must all be there, at least one of them in
  // the bracket, and nothing outside the bracket left over.
  return only(theirs.filter(({ w }) => {
    const both = union(w.core, w.aside);
    return [...all].every((x) => both.has(x)) && [...w.core].every((x) => all.has(x)) && [...w.aside].some((x) => all.has(x) && !w.core.has(x));
  }));
}

/** Cardmarket's initials written out, once a match has said what they stand for. */
export function spellOut(name, product) {
  const m = /\[([A-Z]{3,5})\]/.exec(name), theirs = /\[([^\]]+)\]/.exec(product?.name || "");
  return m && theirs ? name.replace(m[0], `(${theirs[1].split(/\s*\/\s*/).join(", ")})`) : name;
}

/**
 * Cardmarket writes a Nidoran's sex as "[M]" or "[F]", and cleaning the name
 * for a search takes it off with the attacks. They are two Pokémon with two
 * prices, so it goes back on.
 */
export function withSex(name, raw) {
  const sex = /\bNidoran\s*(?:\[([MF])\]|([♂♀]))/i.exec(String(raw || ""));
  return !sex || /[♂♀]/.test(name) ? name : name.replace(/\bNidoran\b/i, `$&${sex[2] || (/m/i.test(sex[1]) ? "♂" : "♀")}`);
}

export default { sealedType, sealedLang, setFromSealed, sealedName, guidePrice, cardType, variantOf, matchProduct, indexProducts, matchGroup, matchSealed, arrangeGroups, findProduct, numberOf, spellOut, withSex };
