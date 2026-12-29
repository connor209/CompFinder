/**
 * A search of UK sellers alone, for our own jobs that look up a dozen cards at once.
 *
 * About two thirds of what sells on eBay UK comes from abroad, so in a search
 * shared by twelve cards there is little room left for the sales the price is
 * made of. SoldComps can ask for one seller country, but its docs say eBay may
 * send others when it finds too few, so every sale is checked again here.
 *
 * Never for visitors: a card page needs the overseas sales too, for a card with
 * under five UK ones.
 */
export const UK_SELLERS = "GB";

const HOME = /^(?:from\s+)?(?:united kingdom|great britain|uk|gb)$/i;
/** true, false, or null when the sale doesn't say. */
export function fromUk(item) {
  const says = String(item?.itemCountry || "").trim() || String(item?.itemLocation || "").trim();
  // No country at all is how a sale by a UK seller has always come back on eBay UK.
  if (!says) return null;
  return HOME.test(says.split(",").pop().trim());
}

/** `comps` with every sale from abroad taken out, and how many of each there were. */
export function ukSales(comps, items) {
  const by = new Map((items || []).map((i) => [String(i.itemId), fromUk(i)]));
  const tally = { uk: 0, unsaid: 0, abroad: 0 };
  const kept = [];
  for (const c of comps || []) {
    const is = by.has(String(c._source?.itemId)) ? by.get(String(c._source.itemId)) : fromUk(c);
    tally[is === null ? "unsaid" : is ? "uk" : "abroad"]++;
    // The rest of the site reads "no location" as a UK seller.
    if (is !== false) kept.push({ ...c, itemLocation: null });
  }
  return { comps: kept, tally };
}

export default { UK_SELLERS, fromUk, ukSales };
