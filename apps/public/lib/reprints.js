/**
 * Anniversary reprints counted as the card they copy.
 *
 * Two sets do this. The 2021 Celebrations Classic Collection and the 2026 30th
 * Classic Collection print old cards again WITH THE OLD NUMBER on them, so a
 * £30 Celebrations Shining Magikarp says 66/64 like the £190 one. And sales of
 * the 30th Celebration's own Sylveon ex (153/128, about £25) turn up under the
 * Prismatic Evolutions number, 156/131, which goes for over £200. On 27 Dec
 * 2026 the two pooled into £125.55, a price neither card sells for.
 *
 * Two steps. The title rule leaves out a sale that says it is one (`reprint`,
 * through settingsForCard). Most don't say, and that is what reprintCut() is
 * for: the ones that do say show where the reprint sells, and an unlabelled
 * sale down there with a clear gap above it is the same thing.
 *
 * A gap on its own is never enough. Across 444 published cards (27 Dec 2026)
 * about 25 had one of 1.6x or more, nearly all old EX cards that were never
 * reprinted, where the cheap half is simply worn. Without labelled reprints
 * nothing here fires.
 *
 * Last Comp only, like the language rule in settings.js: the app prices our
 * own stock, some of which is the reprint.
 */
const OF_2021 = ["celebration", "celebrations", "25th"];
const OF_2026 = ["30th"];

/**
 * The title words that make a sale a reprint of `card` rather than the card.
 * None where the card is itself from one of these sets, or the visitor asked
 * for one. Promos are left alone: both anniversaries gave out new ones.
 * "Anniversary" by itself isn't here, because Evolutions was the 20th's.
 */
export function reprintWords(card, promo = false) {
  if (promo) return [];
  const about = `${card?.set || ""} ${card?.asked || ""} ${card?.q || ""}`;
  if (/\b30th\b/i.test(about)) return [];
  return /\bcelebrations?\b|\b25th\b/i.test(about) ? OF_2026 : [...OF_2026, ...OF_2021];
}

/** Labelled reprints needed before they say anything about the rest. */
export const MIN_LABELLED = 3;
/** How big a step up in price counts as a gap between two cards. */
export const MIN_GAP = 1.8;
/** Sales needed above the gap, so the card is never priced off a leftover few. */
export const MIN_ABOVE = 5;

/**
 * The dearest an unlabelled sale can be and still be taken for the reprint, in
 * pence, or null. It is the bottom of the gap, so a sale inside one still counts. `labelled` and `counted` are totals with postage: sales the title
 * rule left out, and sales still in the price.
 */
export function reprintCut(labelled, counted) {
  if (labelled.length < MIN_LABELLED) return null;
  const tags = [...labelled].sort((a, b) => a - b);
  // The dearest fifth of the labelled ones don't get a say: one is always
  // somebody's hopeful £225.
  const top = tags[Math.ceil(tags.length * 0.8) - 1];
  const all = [...counted, ...tags].sort((a, b) => a - b);
  for (let i = 1; i < all.length; i++) {
    if (all[i - 1] < top || all[i] / all[i - 1] < MIN_GAP) continue;
    return counted.filter((p) => p >= all[i]).length >= MIN_ABOVE ? all[i - 1] : null;
  }
  return null;
}

export default { reprintWords, reprintCut };
