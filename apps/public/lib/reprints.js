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

/**
 * Old cards reprinted under their own number that sell for far more than the
 * reprint: "set|number": [reprint, original], Cardmarket's 30-day averages in
 * euros, 29 Dec 2026. Only how many times dearer matters, so they age slowly.
 *
 * The gap rule above can't help these. On eBay UK nearly every Gengar 94/102 is
 * the reprint (£31.56, where the Triumphant one goes for over £150), so there
 * are never five originals above the gap. Knowing both cards exist, a sale down
 * at the reprint's price is the reprint however few originals are left.
 *
 * Not here: a card under 2.5 times its reprint (Charizard 4, Rayquaza EX 85),
 * where a worn original and a reprint cost the same and nothing tells them
 * apart, and one under about 30 euros, where postage hides the difference.
 */
export const FAR_DEARER = {
  "base set|2": [21, 146], "base set|15": [17, 108], "team rocket|8": [6.9, 86], "team rocket|15": [1.2, 44],
  "gym challenge|15": [4.9, 143], "neo revelation|66": [44, 383], "ex legend maker|88": [17, 226], "ex dragon frontiers|93": [15, 84],
  "pop series 5|17": [131, 3549], "rising rivals|109": [5.7, 47], "supreme victors|145": [6.9, 62], "black & white|113": [19, 56],
  "black & white|114": [19, 94],
  "gym heroes|18": [5.6, 53], "neo destiny|106": [23, 477], "aquapolis|149": [159, 3451], "ex delta species|11": [6.5, 38],
  "ex unseen forces|108": [11, 147], "great encounters|106": [11, 75], "triumphant|94": [46, 387], "triumphant|99": [15, 102],
  "triumphant|100": [14, 53], "noble victories|101": [10, 60], "paldea evolved|203": [76, 368]
};

const middle = (list) => { const s = [...list].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

/**
 * The most a sale of one of those can be and still be taken for the reprint,
 * in pence, or null for any other card. A third of the way up from what
 * labelled reprints go for to the original, on a scale of times rather than
 * pounds: reprints are all new and sell close together, originals run from
 * ruined to perfect, so the doubt belongs nearer the reprint.
 *
 * `labelled` is one side's, UK or overseas, because postage alone puts a £2 card
 * at £10 from abroad. `anywhere` is both, for a side with too few of its own.
 */
export function knownCut(card, labelled, anywhere) {
  const at = FAR_DEARER[`${card?.set || ""}|${String(card?.number || "").split("/")[0].replace(/^0+/, "")}`.toLowerCase()];
  if (!at) return null;
  const from = [labelled, anywhere].find((l) => l.length >= MIN_LABELLED);
  return Math.round((from ? middle(from) : at[0] * 100) * Math.cbrt(at[1] / at[0]));
}

export default { reprintWords, reprintCut, knownCut };
