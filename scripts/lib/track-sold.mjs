/** Which cards the sold tracker looks up today, and what it keeps from each look. */
import { priceCard } from "../../apps/public/lib/price.js";
import { saturatedFrom, visibleDaysFrom } from "../../apps/public/lib/liquidity.js";
import { slabTiers } from "../../apps/public/lib/grading.js";
import { settingsForCard } from "../../apps/public/lib/settings.js";
import { buildCompTokens } from "../../apps/public/lib/tokens.js";
import { queryForCard } from "../../apps/public/lib/card-query.js";
import { DEFAULT_SOLD_WINDOW } from "../../apps/public/lib/windows.js";

import { BUSY, DAILY_LIMIT, hasLook, inBuild, rankCards } from "../../apps/public/lib/studio/builds.js";

export { BUSY, DAILY_LIMIT };
export const PER_SET = 20, MIN_PENCE = 500;
const DAY = 86400000;

/** What is left of today's allowance, so pressing Run twice can't spend it twice. */
export function leftToday(state, limit = DAILY_LIMIT, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  return Math.max(0, limit - [...state.values()].filter((s) => [s.looked_at, s.tried_at].some((t) => t && new Date(t).toISOString().slice(0, 10) === today)).length);
}

/** The dearest cards of every set, dearest first. Cardmarket picks; eBay prices. */
export function chooseCards(items, { perSet = PER_SET, min = MIN_PENCE } = {}) {
  const sets = new Map();
  for (const x of items) {
    if (!x.q || !x.set_slug || !(x.pence >= min)) continue;
    if (!sets.has(x.set_slug)) sets.set(x.set_slug, []);
    sets.get(x.set_slug).push(x);
  }
  return [...sets.values()].flatMap((xs) => xs.sort((a, b) => b.pence - a.pence || a.id - b.id).slice(0, perSet)).map((x) => ({ ...x, top: true })).sort((a, b) => b.pence - a.pence || a.id - b.id);
}

/** Everything worth tracking: the cards in a build, and the dearest of every set. */
export function trackedCards(items, builds = []) {
  const on = builds.filter((b) => !b.paused), by = new Map(chooseCards(rankCards(items)).map((c) => [c.id, c]));
  for (const c of rankCards(items)) if (!by.has(c.id) && on.some((b) => inBuild(b, c))) by.set(c.id, c);
  return [...by.values()].sort((a, b) => b.pence - a.pence || a.id - b.id);
}

/**
 * Lookups we chose to spend on top of the day's: one-off builds alone, so a
 * catch-up can't go on refreshing cards that are already looked after.
 */
export function catchUp(cards, state, { now = Date.now(), limit = 0, builds = [] } = {}) {
  const once = builds.filter((b) => b.repeat === "once" && !b.paused);
  return dueCards(cards.filter((c) => once.some((b) => inBuild(b, c) && !hasLook(b, state.get(c.id)?.looked_at, now))), state, { now, limit, busy: 0, builds: once });
}

/**
 * The same, a set at a time, so some sets are finished rather than every set
 * half done. Whole sets only, the most money per lookup still needed first; one
 * that no longer fits is passed over for one that does. Asked for by hand, so a
 * lookup that failed is tried again: one dead card would leave its set unfinished.
 */
export function wholeSets(cards, state, { now = Date.now(), limit = 0, builds = [] } = {}) {
  const once = builds.filter((b) => b.repeat === "once" && !b.paused);
  const again = new Map([...state].map(([id, s]) => [id, { ...s, tried_at: null }]));
  const due = catchUp(cards, again, { now, limit: Infinity, builds }).today, sets = new Map();
  for (const c of cards) if (once.some((b) => inBuild(b, c))) {
    const s = sets.get(c.set_slug) || { slug: c.set_slug, cards: 0, pence: 0, left: [] };
    s.cards++; s.pence += c.pence; sets.set(c.set_slug, s);
  }
  for (const c of due) sets.get(c.set_slug).left.push(c);
  const picked = [];
  let room = limit;
  for (const s of [...sets.values()].filter((x) => x.left.length).sort((a, b) => b.pence / b.left.length - a.pence / a.left.length || (a.slug < b.slug ? -1 : 1))) if (s.left.length <= room) { picked.push(s); room -= s.left.length; }
  const today = picked.flatMap((s) => s.left);
  return { today, due: due.length, fast: 0, forBuilds: today.length, sets: picked, already: [...sets.values()].filter((x) => !x.left.length).map((x) => ({ slug: x.slug, cards: x.cards })), all: sets.size };
}

/**
 * Today's cards: the fastest sellers every day, then what the builds are
 * waiting for, then the dearest of every other set with what is left. Builds
 * take turns, or a big new one would hold up a weekly one for a month.
 *
 * Due a little early, or a job that starts ten minutes sooner than last time
 * would skip a day. A lookup that failed waits three, or the same dead
 * searches would eat the allowance every morning.
 */
export function dueCards(cards, state, { now = Date.now(), busy = BUSY, limit = DAILY_LIMIT, builds = [] } = {}) {
  const on = builds.filter((b) => !b.paused), get = (c) => state.get(c.id) || {};
  const sells = (c) => Number(get(c).sales_week) || 0;
  const fast = new Set([...cards].filter((c) => sells(c) > 0).sort((a, b) => sells(b) - sells(a) || a.id - b.id).slice(0, busy).map((c) => c.id));
  const since = (t) => (t ? (now - new Date(t).getTime()) / DAY : Infinity);
  const list = [];
  for (const c of cards) {
    const s = get(c), age = since(s.looked_at);
    if (since(s.tried_at) < 2.7 && since(s.tried_at) < age) continue;
    const mine = on.filter((b) => inBuild(b, c)), weekly = age >= 6.7;
    const waiting = mine.filter((b) => (b.repeat === "weekly" ? weekly : !hasLook(b, s.looked_at, now))), wants = waiting.length > 0;
    // A card only a one-off build asked for is finished with once it has been looked up.
    const wave = fast.has(c.id) && age >= 0.7 ? 0 : wants ? 1 : weekly && (!mine.length || mine.some((b) => b.repeat === "weekly") || c.top) ? 2 : null;
    if (wave != null) list.push({ c, wave, age, waiting });
  }
  list.sort((a, b) => a.wave - b.wave || (a.age === b.age ? 0 : b.age - a.age) || b.c.pence - a.c.pence);
  const mine = list.filter((x) => x.wave === 1), queues = on.map((b) => mine.filter((x) => x.waiting.includes(b))), turn = new Set();
  while (turn.size < mine.length) for (const q of queues) { while (q.length && turn.has(q[0])) q.shift(); if (q.length) turn.add(q.shift()); }
  const inTurn = [...list.filter((x) => x.wave === 0), ...turn, ...list.filter((x) => x.wave === 2)].slice(0, limit);
  return { today: inTurn.map((x) => x.c), due: list.length, fast: fast.size, forBuilds: inTurn.filter((x) => x.wave === 1).length };
}

/**
 * Kept prices to work out again from searches already saved, so nothing is spent.
 *
 * Everything, when a pricing rule has changed: the card page applies a rule the
 * moment it ships, and a kept price held the old answer until its next lookup.
 * On 29 Dec 2026 Sylveon ex 156 was £125.55 on its set page and £227.75 on its own.
 *
 * And always, a card with no price of its own whose search is held under another
 * of its Cardmarket products. Base Set's list moved to different products that
 * morning, every kept price stayed behind, and the set lost its page.
 */
export function toRework(looks, items, { everything = false } = {}) {
  const has = new Set(looks.filter((l) => l.looked_at).map((l) => Number(l.id))), held = new Set(looks.filter((l) => l.looked_at).map((l) => l.q));
  const moved = items.filter((x) => x.q && !has.has(Number(x.id)) && held.has(x.q)).map((x) => Number(x.id));
  return { moved, ids: [...(everything ? has : []), ...moved] };
}

/**
 * Cards somebody searched on the site since we last kept a price for them. The
 * lookup is already paid for, so its price and sales are kept as if it were ours,
 * and the tracker counts the card as done.
 *
 * `known` is Map of card id to its saved search's key, one or more cards a key;
 * `saved` is Map of key to when that search was made. A card already being worked
 * out is left to that.
 */
export function searchedSince(looks, known, saved) {
  const had = new Map(looks.map((l) => [Number(l.id), Date.parse(l.looked_at) || 0]));
  return [...known].filter(([id, key]) => saved.has(key) && Date.parse(saved.get(key)) > (had.get(id) || 0)).map(([id]) => id);
}

/** Too many prices lost at once is a broken rule or a bad read, and keeping the old ones is safer. */
export const tooManyLost = (before, lost) => before >= 50 && lost > before * 0.1;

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
  const ten = slabTiers(r.withSlabs, settingsForCard({ ...card, q }), buildCompTokens({ name: card.name, number: card.number }, q), card.number).find((g) => g.label === "PSA 10");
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
