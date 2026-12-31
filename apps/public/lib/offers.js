/**
 * What a Best Offer really went for.
 *
 * SoldComps gives an accepted offer at the price that was ASKED. Asked with
 * hydrateBoa it looks the accepted one up in eBay's Price Guide, for one more
 * lookup a search, and finds about half. Buyers paid 16% less in the middle of 53
 * (31 Dec 2026), and the prices made of them moved by 1% or so, 6% at most. So we
 * only ask on the condition searches, and any price found there is used wherever
 * the same sale turns up again (`applyOffers`).
 *
 * Pure. scripts/check-conditions.mjs pins it.
 */

/** Under this much of the asking price it is likelier the wrong sale than a good deal. */
export const LEAST = 0.3;
const pence = (v) => { const n = Math.round(Number(v) * 100); return n > 0 ? n : null; };
const keyOf = (c) => `${c?._source?.itemId ?? ""}|${String(c?._source?.endedAt || "").slice(0, 10)}`;

/** `comps` with each accepted price we can believe, and any we can't put back to what was asked. */
export function markOffers(comps, items) {
  const by = new Map((items || []).filter((i) => i?.boaHydrated && i.boaAcceptedCurrency === i.soldCurrency).map((i) => [String(i.itemId), i]));
  return (comps || []).map((c) => {
    const i = by.get(String(c._source?.itemId)), asked = pence(i?.boaOriginalPrice), paid = pence(i?.boaAcceptedPrice);
    if (!asked) return c;
    // eBay has returned an "accepted" £3.64 on a £2.77 listing.
    const ok = paid && paid <= asked && paid >= asked * LEAST;
    return ok ? { ...c, itemPricePence: paid, _source: { ...c._source, askedPence: asked } } : { ...c, itemPricePence: asked };
  });
}

/** The rows to keep (offer_prices, migration 069) from comps markOffers() has been over. */
export const offerRows = (comps) => (comps || []).filter((c) => c._source?.askedPence && /^\d+\|\d{4}-\d\d-\d\d$/.test(keyOf(c)))
  .map((c) => ({ item_id: String(c._source.itemId), sold_on: String(c._source.endedAt).slice(0, 10), asked_pence: c._source.askedPence, pence: c.itemPricePence }));

/** The same sales in another search, at what was paid. Only where the price asked is the one we saw. */
export function applyOffers(comps, rows) {
  const by = new Map((rows || []).map((r) => [`${r.item_id}|${r.sold_on}`, r]));
  let changed = 0;
  const out = (comps || []).map((c) => {
    const r = by.get(keyOf(c));
    if (!r || c._source.askedPence || c.itemPricePence !== r.asked_pence) return c;
    changed++;
    return { ...c, itemPricePence: r.pence, _source: { ...c._source, askedPence: r.asked_pence } };
  });
  return { comps: out, changed };
}

export default { LEAST, markOffers, offerRows, applyOffers };
