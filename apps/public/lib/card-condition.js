/**
 * Near mint, lightly, moderately and heavily played prices, off the condition
 * sellers pick from eBay's list.
 *
 * A title rarely says (condition.js), but every ungraded card on eBay has one of
 * four conditions, and SoldComps can search by it (31 Dec 2026).
 *
 * Four searches a card, not eight lookups: near mint, then the other three at once,
 * both with accepted offers looked up, then lightly and moderately played only to
 * say which of those sales is which. What is left is heavily played: on ten cards
 * it was the same list as asking for it, but for one sale in 164.
 *
 * Pure. scripts/check-conditions.mjs pins it.
 */
import { priceCard } from "./price.js";
import { CONDITION_CHOICES } from "./condition-ask.js";

/** eBay's own words, capitals and all: "Lightly played" is ignored without an error, and every sale comes back. */
export const CONDITION_FILTERS = {
  nm: "Near Mint or Better",
  played: "Lightly Played (Excellent)|Moderately Played (Very Good)|Heavily Played (Poor)",
  lp: "Lightly Played (Excellent)",
  mp: "Moderately Played (Very Good)"
};
/** What to add to a sold search of ours. Ungraded singles only. Accepted offers are only looked up where the prices come from. */
export const conditionParams = (which) => `&categoryId=183454&conditionId=4000${which === "lp" || which === "mp" ? "" : "&hydrateBoa=true"}&aspectFilter=${encodeURIComponent(JSON.stringify({ "Card Condition": CONDITION_FILTERS[which] }))}`;

export const LEAST_SALES = 3;
/** How far past the price for every condition near mint may fall short, or a worn copy go over, before it contradicts it. */
export const SLACK = 0.05;
/** A look older than this says nothing: they are taken monthly. */
export const GOOD_FOR_DAYS = 45;

const idOf = (c) => String(c._source?.itemId ?? ""), totalOf = (c) => c.itemPricePence + (c.postagePence || 0);

/** How many of the smaller search are in the other one too. A filter eBay ignored gives the same sales twice. */
export function overlap(nm, played) {
  const a = new Set(nm.map(idOf)), b = new Set(played.map(idOf)), shared = [...a].filter((id) => b.has(id)).length;
  return { shared, of: Math.min(a.size, b.size) };
}

/** The four in order, best first, and what each is called in condition_prices. */
const FOUR = CONDITION_CHOICES.map(([key], i) => [key, ["nm", "lp", "mp", "hp"][i]]);

/**
 * One card's searches, UK sellers only, as a price for each condition. `known` is
 * what the card sells for with every condition together. `lp` and `mp` are left out
 * when too few played ones sold for any of the three to have a price.
 *
 * A sale under two conditions is in neither: it was relisted, or titled "LP/NM".
 * Then what is too cheap goes. Fakes are listed as near mint: four "Shining
 * Charizards" at £6 to £17 took £600 off a near mint price, and the 2026 reprint of
 * Gengar did the same. So a near mint copy has to have made at least half of what
 * the worn ones do together.
 */
export function conditionLook(card, { nm, played, lp = null, mp = null, known }) {
  const [inNm, inPlayed, inLp, inMp] = [nm, played, lp || [], mp || []].map((l) => new Set(l.map(idOf)));
  const side = (comps, floor) => {
    const p = priceCard(card, comps.filter((c) => totalOf(c) >= floor)), used = p.viaName ? 0 : p.used;
    const last = used ? p.rec.included.map((c) => String(c._source?.endedAt || "").slice(0, 10)).sort().at(-1) || null : null;
    return { pence: p.pence > 0 && used >= LEAST_SALES ? p.pence : null, used, last };
  };
  const least = (known || 0) / 10, worn = played.filter((c) => !inNm.has(idOf(c))), all = side(worn, least);
  const only = (yes, no) => side(worn.filter((c) => yes(idOf(c)) && !no(idOf(c))), least), split = !!lp && !!mp, none = { pence: null, used: 0, last: null };
  const by = {
    nm: side(nm.filter((c) => !inPlayed.has(idOf(c))), Math.max((known || 0) / 3, (all.pence || 0) / 2)),
    lp: split ? only((x) => inLp.has(x), (x) => inMp.has(x)) : none,
    mp: split ? only((x) => inMp.has(x), (x) => inLp.has(x)) : none,
    hp: split ? only(() => true, (x) => inLp.has(x) || inMp.has(x)) : none
  };
  return Object.fromEntries(FOUR.flatMap(([, k]) => [[`${k}_pence`, by[k].pence], [`${k}_used`, by[k].used], [`${k}_last`, by[k].last]]));
}

/**
 * What a page may say from a kept row, beside `headline`, its own price for every
 * condition. `by` has the conditions with a price, `why` a word for each without:
 * "few" sales, or "odd" where showing it would contradict the rest of the screen.
 * Near mint can't be under the headline, nor moderately or heavily played over it,
 * and no condition can go for more than a better one: the one with fewer sales goes.
 */
export function keptBands(row, headline, now = Date.now()) {
  if (!row || !(headline > 0) || row.hp_used == null || !(now - Date.parse(row.looked_at) < GOOD_FOR_DAYS * 86400000)) return null;
  const why = {};
  const kept = FOUR.map(([key, k]) => ({ key, k, pence: row[`${k}_pence`], used: row[`${k}_used`], last: row[`${k}_last`] || null })).filter((b) => {
    if (!b.pence) why[b.key] = "few";
    else if ((b.k === "nm" && b.pence < headline * (1 - SLACK)) || (/^[mh]p$/.test(b.k) && b.pence > headline * (1 + SLACK))) why[b.key] = "odd";
    return !why[b.key];
  });
  for (let i = 0; i + 1 < kept.length;) {
    if (kept[i + 1].pence <= kept[i].pence) { i++; continue; }
    why[kept.splice(kept[i + 1].used <= kept[i].used ? i + 1 : i, 1)[0].key] = "odd";
    i = 0;
  }
  return { by: Object.fromEntries(kept.map(({ key, pence, used, last }) => [key, { pence, used, last }])), why, picked: true, at: row.looked_at };
}

export default { CONDITION_FILTERS, conditionParams, LEAST_SALES, SLACK, GOOD_FOR_DAYS, overlap, conditionLook, keptBands };
