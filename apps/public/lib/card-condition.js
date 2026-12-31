/**
 * Near mint and played prices off the condition sellers pick from eBay's list.
 *
 * A title rarely says (condition.js), but every ungraded card on eBay has one of
 * four conditions, and SoldComps can search by it. On 20 older cards that gave
 * both prices for 12, where titles manage 7 in 439 (31 Dec 2026).
 *
 * Pure. scripts/check-conditions.mjs pins it.
 */
import { priceCard } from "./price.js";

/** eBay's own words, capitals and all: "Lightly played" is ignored without an error, and every sale comes back. */
export const CONDITION_FILTERS = {
  nm: "Near Mint or Better",
  played: "Lightly Played (Excellent)|Moderately Played (Very Good)|Heavily Played (Poor)"
};
/** What to add to a sold search of ours. Ungraded singles only, with accepted offers looked up. */
export const conditionParams = (which) => `&categoryId=183454&conditionId=4000&hydrateBoa=true&aspectFilter=${encodeURIComponent(JSON.stringify({ "Card Condition": CONDITION_FILTERS[which] }))}`;

export const LEAST_SALES = 3;
/** Closer than this and the two are one price. */
export const APART = 1.1;
/** A look older than this says nothing: they are taken monthly. */
export const GOOD_FOR_DAYS = 45;

const idOf = (c) => String(c._source?.itemId ?? ""), totalOf = (c) => c.itemPricePence + (c.postagePence || 0);

/** How many of the smaller search are in the other one too. A filter eBay ignored gives the same sales twice. */
export function overlap(nm, played) {
  const a = new Set(nm.map(idOf)), b = new Set(played.map(idOf)), shared = [...a].filter((id) => b.has(id)).length;
  return { shared, of: Math.min(a.size, b.size) };
}

/**
 * One card's two searches, UK sellers only, as the price on each side. `known` is
 * what the card sells for with every condition together.
 *
 * A sale in both is in neither: it was relisted, or titled "LP/NM". Then what is
 * too cheap goes. Fakes are listed as near mint: four "Shining Charizards" at £6
 * to £17 took £600 off a near mint price, and the 2026 reprint of Gengar did the
 * same. So a near mint copy has to have made at least half the played price.
 */
export function conditionLook(card, { nm, played, known }) {
  const inNm = new Set(nm.map(idOf)), inPlayed = new Set(played.map(idOf));
  const side = (comps, other, floor) => {
    const p = priceCard(card, comps.filter((c) => !other.has(idOf(c)) && totalOf(c) >= floor));
    return p.pence > 0 && !p.viaName && p.used >= LEAST_SALES ? { pence: p.pence, used: p.used } : { pence: null, used: p.viaName ? 0 : p.used };
  };
  const worn = side(played, inNm, (known || 0) / 10);
  const mint = side(nm, inPlayed, Math.max((known || 0) / 3, (worn.pence || 0) / 2));
  return { nm_pence: mint.pence, nm_used: mint.used, played_pence: worn.pence, played_used: worn.used };
}

/**
 * What a page may say from a kept row, beside `headline`, its own price. The price
 * for every condition has to sit between the two, or they contradict each other on
 * one screen, and then we say nothing. `close` is enough sales and no real gap.
 */
export function keptBands(row, headline, now = Date.now()) {
  if (!row || !(headline > 0) || !(now - Date.parse(row.looked_at) < GOOD_FOR_DAYS * 86400000)) return null;
  const nm = row.nm_pence, played = row.played_pence;
  if (nm && played && nm < played * APART) return { close: true };
  if ((nm && nm < headline) || (played && played > headline) || (!nm && !played)) return null;
  // On one side alone, the same price again tells nobody anything.
  if ((!nm && played >= headline) || (!played && nm <= headline)) return null;
  return { nmPence: nm || null, nmCount: nm ? row.nm_used : 0, playedPence: played || null, playedCount: played ? row.played_used : 0, picked: true, at: row.looked_at };
}

export default { CONDITION_FILTERS, conditionParams, LEAST_SALES, APART, GOOD_FOR_DAYS, overlap, conditionLook, keptBands };
