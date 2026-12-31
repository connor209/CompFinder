/**
 * Roughly what a cheap card goes for, when it hardly ever sells by itself.
 *
 * Commons sell off "pick your card" listings. eBay gives us that listing's title,
 * a price and a date, but never which card went, and the price looks like the
 * listing's lowest and not what the buyer paid. So this is a range for a KIND of
 * card in a set, never a card's price: it is for a card with under three sales of
 * its own, it says it's a guide, and it never goes in a history or a ranking.
 *
 * Pure. scripts/sweep-set.mjs fills it (swept_gauges, migration 067).
 */
/** Fewer lists than this is a few sellers' opinion. */
export const MIN_LISTS = 8;
/** A Cardmarket average this far over the range means the card isn't one of the cheap ones. */
export const TOO_DEAR = 1.5;

const LIST = /\b(?:choose|pick|select(?:ion)?|singles|complete your)\b/i;
// More than one card for the money, or not cards at all.
const NOT_ONE = /\b(?:playsets?|bulk|bundles?|sealed|boosters?|packs?|tins?|etb|elite trainer|codes?|psa|cgc|graded|buy \d+|get \d+|x ?\d+|\d+ ?x|full art|illustration|secret|ultra rares?|ex|promos?)\b/i;
const OTHER_LANGUAGE = /\b(?:japanese|korean|chinese|german|french|italian|spanish)\b/i;

/** What a list sells: "plain" (commons and uncommons), "reverse", "pokeball", "masterball", or null when it's a mix or can't be told. */
export function listKind(title) {
  const t = String(title || "");
  if (!LIST.test(t) || NOT_ONE.test(t) || OTHER_LANGUAGE.test(t) || /\d{1,3}\s*\/\s*\d{2,3}/.test(t)) return null;
  const poke = /pok[eé]\s*-?\s*ball/i.test(t), master = /master\s*-?\s*ball/i.test(t), reverse = /\brev(?:erse)?\b/i.test(t);
  const plain = /\b(?:common|uncommon|commons|uncommons|non[\s-]*(?:holo|foil))\b/i.test(t);
  if (poke && master) return null;
  if (master) return "masterball";
  if (poke) return "pokeball";
  // "Common/Uncommon/Reverse" is both, and so is "Holo / Reverse Holo".
  if (reverse) return plain || /\bholos?\s*(?:\/|&|and|\|)\s*rev/i.test(t) || /rev\w*(?:\s*holo\w*)?\s*(?:\/|&|and|\|)\s*(?:reg\w*\s+)?holo/i.test(t) ? null : "reverse";
  return plain ? "plain" : null;
}

const at = (xs, q) => { const i = (xs.length - 1) * q, lo = Math.floor(i); return Math.round(xs[lo] + (xs[Math.min(lo + 1, xs.length - 1)] - xs[lo]) * (i - lo)); };

const words = (x) => String(x || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * The middle half of what the lists charge, by kind, one vote a listing. Nothing
 * on under MIN_LISTS of them, nor off a list for another set, which eBay slips in.
 * `mine` says whose a title is where the set's name isn't enough (scripts/lib/guide-sets.mjs).
 * Never for Master Ball patterns: they run from £4 to £65, so "from £2" misleads.
 */
export function gaugesFrom(sales, set = "", mine = (title) => words(title).includes(words(set))) {
  const by = new Map();
  for (const s of sales || []) {
    const kind = listKind(s.title), item = s._source?.itemId, pence = (Number(s.itemPricePence) || 0) + (Number(s.postagePence) || 0);
    if (!kind || kind === "masterball" || !mine(s.title) || !item || !(s.itemPricePence > 0)) continue;
    const lists = by.get(kind) || by.set(kind, new Map()).get(kind);
    lists.set(String(item), Math.min(pence, lists.get(String(item)) ?? Infinity));
  }
  return [...by].filter(([, lists]) => lists.size >= MIN_LISTS).map(([kind, lists]) => {
    const xs = [...lists.values()].sort((a, b) => a - b);
    return { printing: kind, low: at(xs, 0.25), high: at(xs, 0.75), lists: lists.size };
  });
}

/**
 * The gauge to show for one card in one printing, or null.
 * `used` is its own sales and `guide` Cardmarket's average for the ordinary copy.
 */
export function gaugeFor({ rarity, printing, used, guide }, gauges) {
  if (used >= 3 || !/^(?:common|uncommon|rare)$/i.test(rarity || "") || (printing === "plain" && /^rare$/i.test(rarity))) return null;
  const g = (gauges || []).find((x) => x.printing === printing);
  if (!g || (guide > 0 && guide > g.high * TOO_DEAR)) return null;
  return g;
}

export default { MIN_LISTS, TOO_DEAR, listKind, gaugesFrom, gaugeFor };
