/** Which cards the sold tracker looks up today, and what it keeps from each look. */
import { priceCard } from "../../apps/public/lib/price.js";
import { saturatedFrom, visibleDaysFrom } from "../../apps/public/lib/liquidity.js";
import { slabTiers } from "../../apps/public/lib/grading.js";
import { settingsForCard } from "../../apps/public/lib/settings.js";
import { buildCompTokens } from "../../apps/public/lib/tokens.js";
import { queryForCard } from "../../apps/public/lib/card-query.js";
import { DEFAULT_SOLD_WINDOW } from "../../apps/public/lib/windows.js";

export const PER_SET = 20, MIN_PENCE = 500, BUSY = 100, DAILY_LIMIT = 260;
const DAY = 86400000;

/** What is left of today's allowance, so pressing Run twice can't spend it twice. */
export function leftToday(state, limit = DAILY_LIMIT, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  return Math.max(0, limit - [...state.values()].filter((s) => new Date(s.looked_at).toISOString().slice(0, 10) === today).length);
}

/** The dearest cards of every set, dearest first. Cardmarket picks; eBay prices. */
export function chooseCards(items, { perSet = PER_SET, min = MIN_PENCE } = {}) {
  const sets = new Map();
  for (const x of items) {
    if (!x.q || !x.set_slug || !(x.pence >= min)) continue;
    if (!sets.has(x.set_slug)) sets.set(x.set_slug, []);
    sets.get(x.set_slug).push(x);
  }
  return [...sets.values()].flatMap((xs) => xs.sort((a, b) => b.pence - a.pence || a.id - b.id).slice(0, perSet)).sort((a, b) => b.pence - a.pence || a.id - b.id);
}

/**
 * Today's cards. The fastest sellers are due every day and the rest every
 * seven. Due a little early, or a job that starts ten minutes sooner than
 * yesterday would skip a day.
 */
export function dueCards(cards, state, { now = Date.now(), busy = BUSY, limit = DAILY_LIMIT } = {}) {
  const sells = (c) => Number(state.get(c.id)?.sales_week) || 0;
  const fast = new Set([...cards].filter((c) => sells(c) > 0).sort((a, b) => sells(b) - sells(a) || a.id - b.id).slice(0, busy).map((c) => c.id));
  const age = (c) => { const at = state.get(c.id)?.looked_at; return at ? (now - new Date(at).getTime()) / DAY : Infinity; };
  const late = (c) => age(c) / (fast.has(c.id) ? 1 : 7);
  const due = cards.filter((c) => age(c) >= (fast.has(c.id) ? 0.7 : 6.7));
  // Busy ones first, then whatever has waited longest; never looked up beats everything but busy.
  due.sort((a, b) => fast.has(b.id) - fast.has(a.id) || (late(a) === late(b) ? 0 : late(b) - late(a)) || b.pence - a.pence);
  return { today: due.slice(0, limit), due: due.length, fast: fast.size };
}

/**
 * One look, as the rows it becomes. `card` is cardFromRow()'s, so the price is
 * the card page's own, and `res` is /api/price's answer.
 *
 * `dropped` is the sales this look saw and did not count: a rule that has
 * learned better takes its old mistakes out of the history. A sale it simply
 * didn't see stays, because eBay's search leaves real ones out some days.
 */
export function readLook(card, res, now = new Date()) {
  const comps = res.comps || [], at = now.toISOString(), q = queryForCard(card);
  const r = priceCard({ ...card, q }, comps);
  const ten = slabTiers(r.allComps, settingsForCard({ ...card, q }), buildCompTokens({ name: card.name, number: card.number }, q), card.number).find((g) => g.label === "PSA 10");
  const days = Math.max(1, (saturatedFrom(res, comps) && visibleDaysFrom(comps, now.getTime())) || DEFAULT_SOLD_WINDOW);
  const row = {
    id: card.id, q, pence: r.pence, used: r.used, uk_pence: r.marketPence, uk_used: r.marketUsed,
    psa10_pence: ten?.medianPence ?? null, psa10_used: ten?.count ?? 0,
    sales_week: Math.round((r.wide.used / days) * 700) / 100, looked_at: at
  };
  // Matched on the name alone, the pool can hold other printings: fine beside a warning, wrong in a history.
  if (r.viaName) return { row, sales: [], dropped: [] };
  const sales = new Map();
  const add = (c, uk) => { const k = saleKey(c); if (k && c.totalPence > 0 && !sales.has(k.join())) sales.set(k.join(), { card_id: card.id, item_id: k[0], sold_on: k[1], pence: Math.round(c.totalPence), uk }); };
  (r.marketRec?.included || []).forEach((c) => add(c, true));
  (r.wide.rec?.included || []).forEach((c) => add(c, false));
  const dropped = [...new Set(comps.map(saleKey).filter((k) => k && !sales.has(k.join())).map((k) => k[0]))].filter((id) => ![...sales.values()].some((s) => s.item_id === id));
  return { row, sales: [...sales.values()], dropped };
}
const saleKey = (c) => {
  const id = String(c._source?.itemId ?? ""), day = String(c._source?.endedAt || "").slice(0, 10);
  return /^\d+$/.test(id) && /^\d{4}-\d\d-\d\d$/.test(day) ? [id, day] : null;
};
