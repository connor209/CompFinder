/**
 * Why a sale you can see on eBay isn't in the price.
 *
 * The workings screen is the trust screen, so these strings have to describe
 * what the pipeline ACTUALLY did. They are keyed on the engine's own reason
 * codes (`exclusionReason`, set in packages/core/pricing.js) rather than
 * re-derived from the titles, so a rule change can't leave the copy behind
 * describing a filter that no longer exists.
 *
 * A code with no entry here still shows — as its raw code — because a silent
 * drop would make the counted and excluded totals disagree with each other on
 * the one screen where the arithmetic is the product.
 */
export const EXCLUSION_LABELS = {
  nameMismatch: "Different card",
  variantMismatch: "Reverse holo, not the plain print",
  otherVersion: "Another version of this card",
  graded: "Graded slabs (PSA, ACE, CGC)",
  // The mirror image, for a search that named a grade: there the slabs are the
  // evidence and the raw copies are the contamination.
  rawCopy: "Raw copies (you searched for a graded card)",
  otherGrade: "A slab, but a different grade",
  multiCardLot: "Sold as part of a bundle or lot",
  bundle: "Sold as part of a bundle or lot",
  pickYourOwn: "“Choose your card” pick-list",
  notACard: "Not a card: custom, proxy or sealed",
  proxy: "Proxy or custom-made",
  nonUkLocation: "Overseas seller",
  foreignPrint: "Japanese or other non-English print",
  setMismatch: "A different set",
  catalogMismatch: "Different product",
  catalogSignal: "Different product",
  promoVariant: "A promo printing, not this one",
  stampedCopy: "Stamped copies, which are priced apart",
  preorder: "Sold before the set was out",
  reprint: "An anniversary reprint, not this card",
  likelyReprint: "Priced like the anniversary reprint",
  plainPrinting: "Ordinary copies (you asked about a stamped one)",
  priceOutlier: "Price far above the rest",
  priceOutlierLow: "Price far below the rest",
  highPostage: "Postage out of line with the item",
  damaged: "Described as damaged or fake"
};

/** The same reasons in a word or two, for a short list. */
const SHORT = {
  nameMismatch: "Other card", variantMismatch: "Other printing", otherVersion: "Other version", graded: "Slab", rawCopy: "Raw copy", otherGrade: "Other grade",
  multiCardLot: "Bundle", bundle: "Bundle", pickYourOwn: "Pick-list", notACard: "Not a card", proxy: "Fake", nonUkLocation: "Overseas",
  foreignPrint: "Not English", setMismatch: "Other set", catalogMismatch: "Other item", catalogSignal: "Other item",
  promoVariant: "Promo", stampedCopy: "Stamped", preorder: "Pre-order", reprint: "Reprint", likelyReprint: "Likely reprint", plainPrinting: "Unstamped", priceOutlier: "Far too dear", priceOutlierLow: "Far too cheap",
  highPostage: "Odd postage", damaged: "Damaged"
};
export const shortLabel = (reason) => SHORT[reason] || "Left out";

export function labelFor(reason) {
  return EXCLUSION_LABELS[reason] || reason;
}

/**
 * Excluded comps → one row per rule that actually fired, biggest first.
 *
 * Rules that share a label are merged, because "bundle" and "multiCardLot" are
 * one idea to a reader and two codes to the engine — listing them twice reads
 * like a bug rather than a distinction.
 */
export function groupExclusions(excluded = []) {
  const byLabel = new Map();
  for (const comp of excluded) {
    const label = labelFor(comp.exclusionReason || "other");
    byLabel.set(label, (byLabel.get(label) || 0) + 1);
  }
  return [...byLabel.entries()]
    .map(([reason, n]) => ({ reason, n }))
    .sort((a, b) => b.n - a.n || a.reason.localeCompare(b.reason));
}

export default { EXCLUSION_LABELS, labelFor, groupExclusions };
