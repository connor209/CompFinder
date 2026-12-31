/**
 * What each version of a card sells for: the ordinary copy, the reverse holo and
 * the ball patterns, off the prices the set sweeps keep (migration 067).
 *
 * Three answers and never a fourth: a price from MIN_SALES UK sales or more, a
 * range for that kind of card off "pick your card" lists (price-gauge.js), or
 * nothing. A price on one or two sales is not shown at all.
 *
 * Pure, so the set page, the card page and the check read it the same way.
 */
import { gbp } from "./money.js";
import { gaugeFor } from "./price-gauge.js";

export const MIN_SALES = 3;
/** On fewer sales than SURE, a price this many times off what that kind of card costs is more likely the wrong card. */
const SURE = 5, FAR = 3;
/** Where a set has too few lists to say, a cheap card's ordinary copy costs about this. */
const USUAL = 150;

export const PRINTING_KEYS = ["plain", "reverse", "pokeball", "masterball"];
export const PRINTINGS = [["plain", "Standard"], ["reverse", "Reverse holo"], ["pokeball", "Poke Ball"], ["masterball", "Master Ball"]];

/** Commons, uncommons and plain rares: the cards that also come as a reverse holo. */
export const isLow = (r) => /^(?:common|uncommon|rare|holo rare|rare holo)$/i.test(r?.rarity || "");
/** Sets whose cheaper cards also come in ball patterns, and the last Pokemon in each: only those have a Master Ball one. */
export const PATTERN_SETS = { "prismatic evolutions": 92, "black bolt": 78, "white flare": 78 };

/** Sets with no reverse holos: everything before Legendary Collection in 2002, and promos, kits and other small prints. Offering one there would be offering nothing. */
const NO_REVERSE = /^(?:base set(?: 2)?|jungle|fossil|team rocket|gym (?:heroes|challenge)|neo \w+|southern islands|celebrations|30th celebration|detective pikachu|dragon vault|double crisis|shiny collection|raid battle|futsal.*|pok[eé]mon rumble|w promotional)$|\bpromos?\b|trainer kit|starter set|mcdonald|burger king|\bpop series|prize pack|\bwcd\b|battle academy|trick or trade|card game classic|world collection|professor program|creator pack|best of game|additionals/i;

/** The versions a card was printed in, in an English set. */
export function printingsOf(set, row) {
  // TG06, GG01, RC5: the extra cards at the back of a set, and none of them has one.
  if (!isLow(row) || /^\s*[a-z]/i.test(row.number || "") || NO_REVERSE.test(String(set).trim())) return ["plain"];
  const last = PATTERN_SETS[String(set).toLowerCase()];
  return ["plain", "reverse", ...(last ? ["pokeball"] : []), ...(last && Number(row.number) <= last ? ["masterball"] : [])];
}

/**
 * One card's versions, each { printing, label } with a price ({ pence, used }), a
 * range ({ low, high, lists }) or neither. `found` is printing to its kept
 * { pence, used }, `guide` Cardmarket's average, and `known` the price its own
 * page leads with, which beats ours so the two can't disagree.
 */
export function versionsOf({ set, row, found = {}, gauges = [], guide = null, known = null }) {
  return printingsOf(set, row).map((printing) => {
    const base = { printing, label: PRINTINGS.find(([k]) => k === printing)[1] };
    if (printing === "plain" && known?.pence > 0) return { ...base, pence: known.pence, used: known.used };
    const p = found[printing], usual = gauges.find((g) => g.printing === printing)?.high || (printing !== "plain" ? null : guide >= 500 ? guide : USUAL);
    const odd = p && p.used < SURE && usual && isLow(row) && (p.pence > usual * FAR);
    if (p && p.used >= MIN_SALES && !odd) return { ...base, pence: p.pence, used: p.used };
    const g = gaugeFor({ rarity: row.rarity, printing, used: 0, guide }, gauges);
    return g ? { ...base, low: g.low, high: g.high, lists: g.lists } : base;
  });
}

/** What a spreadsheet's Version or Printing column says. Anything we don't price apart is the ordinary copy. */
export function readPrinting(v) {
  const s = String(v || "");
  if (/master\s*-?\s*ball/i.test(s)) return "masterball";
  if (/pok[eé]\s*-?\s*ball/i.test(s)) return "pokeball";
  return /\brev(?:erse)?\b/i.test(s) ? "reverse" : "plain";
}
export const labelOf = (printing) => PRINTINGS.find(([k]) => k === printing)?.[1] || PRINTINGS[0][1];

/** A guide in words. Half the lists for some sets are all at £0.99. */
export const rangeOf = (v) => (v.high - v.low <= 5 ? `about ${gbp(v.low)}` : `${gbp(v.low)} to ${gbp(v.high)}`);

export default { MIN_SALES, PRINTINGS, PATTERN_SETS, isLow, printingsOf, versionsOf, readPrinting, labelOf, rangeOf };
