/**
 * Sales that aren't an ordinary raw copy at an ordinary price, whatever the title says.
 *
 * SLABS. eBay makes a card's seller say Graded or Ungraded, and it reaches us as the
 * sale's condition: "New (other)" for graded, "Pre-owned" for not. Of 135,000 sales read on
 * 29 December 2026, 85% of the first named a grade in the title and under one in a
 * thousand of the second did. The other 15% are slabs nobody wrote down: a
 * £3,078 "Umbreon ex ... Holo 161/131" beside £720 raw ones.
 *
 * PRICES. With those gone, a counted sale over twice the middle is rare:
 * swirls, "+ others", a stamped copy, somebody overpaying. The price is an average, so one is enough to move it. A few going for far LESS are damaged, a print, or another
 * card under this one's number, but on an old card that is just a worn copy, so the low
 * side is only judged on recent sets.
 *
 * Last Comp only. Core keeps its own, much wider, limits for both products.
 */
const SAYS_RAW = /\b(?:un|non[\s-]?|not\s+)graded\b/i;
export const declaredSlab = (comp) => /^new \(other\)$/i.test(String(comp?.condition || "").trim()) && !SAYS_RAW.test(comp?.title || "");

/** The Scarlet & Violet era, oldest first: the sets the sweep covers. */
export const SV_ERA = ["Scarlet & Violet", "Paldea Evolved", "Obsidian Flames", "151", "Paradox Rift", "Paldean Fates", "Temporal Forces", "Twilight Masquerade", "Shrouded Fable", "Stellar Crown", "Surging Sparks", "Prismatic Evolutions", "Journey Together", "Destined Rivals", "Black Bolt", "White Flare"];
const RECENT = new Set([...SV_ERA, "Mega Evolution", "Phantasmal Flames", "Ascended Heroes", "Perfect Order", "Chaos Rising", "Pitch Black", "Delta Reign", "30th Celebration"].map((s) => s.toLowerCase()));

/**
 * Twice, on a recent set, was 2.5 until 31 December 2026: a £9.95 Exeggcute sat among nine
 * at about £4.14. Judged on what sold in the 30 days after, twice was closer on 31 of the 32
 * prices it moved; 1.75 only on 44 of 54. Three times on OLD sets was closer on 87 of 101,
 * and took Loudred 35 from £24.38 to £2.92, so old sets stay where they were.
 */
/** An old card in much better shape can fetch three times a worn one: a Skyridge Raikou at £364 beside £105. */
export const FAR_ABOVE = 2, FAR_ABOVE_OLD = 4, FAR_BELOW = 0.4;
/** Sales needed before any can be called a stray, and the most of them that can be. Past that it is two kinds of card, not strays. */
export const ENOUGH = 5, MOST = 0.25;

/**
 * Which of these totals stand alone, as { high: Set, low: Set } of places in the list.
 * `gone` is how many core already left out for their price, { high, low }: they count
 * towards the most there can be, or two rules in turn could take every good sale.
 */
export function strays(totals, set, gone = {}) {
  const out = { high: new Set(), low: new Set() };
  if (totals.length < ENOUGH) return out;
  const recent = RECENT.has(String(set || "").toLowerCase());
  const s = [...totals].sort((a, b) => a - b), m = s.length >> 1, mid = s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  totals.forEach((p, i) => { if (p > mid * (recent ? FAR_ABOVE : FAR_ABOVE_OLD)) out.high.add(i); else if (p < mid * FAR_BELOW && recent) out.low.add(i); });
  for (const k of ["high", "low"]) if (out[k].size + (gone[k] || 0) > (totals.length + (gone[k] || 0)) * MOST) out[k].clear();
  return out;
}
