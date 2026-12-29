/**
 * Turn one day of prices into everything the market pages show.
 *
 * Pure. scripts/build-market.mjs does the reading and writing; this decides
 * what goes on which board. Nothing a page needs is worked out on the page, so
 * a visit is one small read however many cards are behind it.
 */
import { cardFromRow, normaliseQuery, queryForCard } from "../card-query.js";
import { slugify } from "../slug.js";
import { LANES } from "./facts.js";
import { WHY, judgeMove, indexSeries, pickDate } from "./signals.js";

/** Below this (euros) a card can't be on a movers board: pennies move by 50% daily. */
export const BOARD_FLOOR = 10;
const BOARD_SIZE = 25;
const PER_NAME = 2; // two printings of one Pokémon per board, or Charizard owns it

const num = (v) => (v == null || v === "" ? null : Number(v));
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
};
const round = (v, dp = 4) => (v == null ? null : Math.round(v * 10 ** dp) / 10 ** dp);

/** The one guide figure used everywhere: the last week's sales, else the trend. */
export function guideEur(row) {
  return num(row?.avg7) || num(row?.trend) || num(row?.avg30) || null;
}

/**
 * Not a single card in the hand: sealed, code cards, oversized, and the World
 * Championship reprints, which the catalogue files beside the real ones.
 */
const NOT_A_SINGLE = /\b(booster|elite trainer|theme deck|tin|bundle|blister|code card|online code|jumbo|oversized|playmat|sleeves)\b/i;
const NOT_A_SET = /world championship|online code|sealed|jumbo|oversized/i;

export function isBoardCard(row) {
  if ((row.game || "pokemon") !== "pokemon") return false;
  if (NOT_A_SINGLE.test(row.name || "") || NOT_A_SET.test(row.expansion || "")) return false;
  return !!row.collector_number && cardFromRow(row).language === "English";
}

/**
 * The one Cardmarket product each card page is about, by the page's query.
 *
 * Cardmarket files a stamped promo, a metal copy, a jumbo and Base Set's
 * shadowless print beside the ordinary card, under the same name, number and
 * set. We have nothing to tell them apart by, so they all lead to one page, and
 * that page prices the ordinary card. On 29 Dec 2026 the front page had a
 * Charmander 004 from 151 at £75.79 (a promo) that opened on £2.37.
 *
 * The ordinary one is whichever isn't marked as something else, then the one
 * Cardmarket listed first. `catalogue` has to be every card, not only the ones
 * worth €1: that Charmander is a 10c common.
 */
const EXTRA = /^(promo|oversized|fixed)$/i;
export function plainCards(catalogue) {
  const best = new Map();
  const before = (a, b) => EXTRA.test(a.rarity || "") - EXTRA.test(b.rarity || "") || a.cardmarket_id - b.cardmarket_id;
  for (const row of catalogue) {
    if (!isBoardCard(row)) continue;
    const q = normaliseQuery(queryForCard(cardFromRow(row))), held = best.get(q);
    if (!held || before(row, held) < 0) best.set(q, row);
  }
  return new Set([...best.values()].map((r) => r.cardmarket_id));
}

/** The dates a build compares: today, a week back, a month back, three months. */
export function windowDates(dates, asOf) {
  return { week: pickDate(dates, asOf, 7, 3), month: pickDate(dates, asOf, 30, 5), quarter: pickDate(dates, asOf, 90, 8) };
}

/**
 * The index's points: one a week, ending today. Only the last 17 weeks, because
 * past that the history is thinned to Sundays, so a Sunday build would reach
 * back further than a Saturday one and every line would restart somewhere else.
 */
export function indexDates(held, asOf, weeks = 17) {
  // A night the job missed uses the day beside it, so a week isn't left out.
  const recent = held.filter((d) => Date.parse(asOf) - Date.parse(d) <= weeks * 7 * 86400000);
  const picked = Array.from({ length: weeks + 1 }, (_, i) => (i === weeks ? asOf : pickDate(recent, asOf, (weeks - i) * 7, 3)));
  return [...new Set(picked.filter(Boolean))];
}

function entry(c, pct, was) {
  return {
    id: c.id, q: c.q, name: c.name, number: c.number, set: c.set, image: c.image,
    lane: c.lane, artist: c.artist, pence: c.pence, wasPence: was, pct: round(pct)
  };
}

/** Keeps the first PER_NAME of each name, in the order given. */
function spread(cards) {
  const seen = new Map();
  return cards.filter((c) => {
    const n = seen.get(c.name) || 0;
    seen.set(c.name, n + 1);
    return n < PER_NAME;
  }).slice(0, BOARD_SIZE);
}

function board(cards, win, dir) {
  return spread(cards.filter((c) => {
    const m = c.moves[win];
    return m && m.ok && Math.max(c.eur, num(c.then[win]?.avg7) || 0) >= BOARD_FLOOR && dir * m.pct >= 0.03;
  }).sort((a, b) => dir * (b.moves[win].pct - a.moves[win].pct)))
    .map((c) => entry(c, c.moves[win].pct, c.was[win]));
}

/** The dearest cards whose week we believe, moving or not: the steady ones fill in the front page's chart. */
function dearest(cards) {
  return spread(cards.filter((c) => c.image && c.moves.week?.ok).sort((a, b) => b.eur - a.eur))
    .map((c) => entry(c, c.moves.week.pct, c.was.week));
}

/**
 * Sleepers: cards that have climbed at every step for three months without
 * ever being loud enough to make a movers board.
 *
 * Three months ago < one month ago < one week ago < now, each leg up by no
 * more than 35%, 12% to 120% in all, and copies on sale that have come up
 * too. It describes what has happened. It is not a forecast, and the page
 * says so.
 */
export function isSleeper(c) {
  const q = num(c.then.quarter?.avg7), m = num(c.then.month?.avg7), w = num(c.then.week?.avg7), n = c.eur;
  if (!q || !m || !w || !n || n < 8 || n > 250) return false;
  if ([m / q, w / m, n / w].some((l) => l < 0.995 || l > 1.35)) return false;
  const all = n / q - 1;
  if (all < 0.12 || all > 1.2) return false;
  if (!c.moves.quarter?.ok || !c.moves.month?.ok) return false;
  const low = num(c.now.low), lowThen = num(c.then.quarter?.low);
  return !!(low && lowThen && low > lowThen * 1.05);
}

/** How a group of cards moved together: the middle card, not the loudest. */
function groupMove(cards, win) {
  const ok = cards.filter((c) => c.moves[win]?.ok);
  return ok.length >= 5 ? round(median(ok.map((c) => c.moves[win].pct))) : null;
}

function groupBy(cards, key, floorEur) {
  const m = new Map();
  for (const c of cards) {
    if (!c[key] || c.eur < floorEur) continue;
    if (!m.has(c[key])) m.set(c[key], []);
    m.get(c[key]).push(c);
  }
  return [...m];
}

function summarise(name, list) {
  const top = [...list].sort((a, b) => b.eur - a.eur).slice(0, 6);
  const mover = list.filter((c) => c.moves.month?.ok && c.eur >= BOARD_FLOOR && c.moves.month.pct > 0.03)
    .sort((a, b) => b.moves.month.pct - a.moves.month.pct)[0];
  return {
    name, slug: slugify(name), cards: list.length, totalPence: list.reduce((s, c) => s + c.pence, 0),
    week: groupMove(list, "week"), month: groupMove(list, "month"),
    top: top.map((c) => entry(c, c.moves.month?.ok ? c.moves.month.pct : null, c.was.month ?? null)),
    mover: mover ? entry(mover, mover.moves.month.pct, mover.was.month) : null
  };
}

/**
 * rows      card_catalog rows
 * latest    Map(id -> cm_price_latest row)
 * past      { week|month|quarter: Map(id -> cm_price_history row) | null }
 * catalogue every Pokémon row, priced or not, to tell a card from its promo copies
 * series    Map(id -> Map(date -> { avg7, low })), for `dates`, oldest first
 */
export function buildMarket({ rows, catalogue = rows, latest, past, series, dates, windows, asOf, rate, factsFor }) {
  const toPence = (eur) => (eur == null ? null : Math.round(eur * rate * 100));
  const plain = plainCards(catalogue);
  const all = [], cards = [];
  const refused = [];
  for (const row of rows) {
    if (!isBoardCard(row)) continue;
    const now = latest.get(row.cardmarket_id);
    const eur = guideEur(now);
    if (!eur) continue;
    const base = cardFromRow(row);
    const c = {
      ...base, q: queryForCard(base), ...factsFor(row),
      setSlug: slugify(base.set), now, eur, pence: toPence(eur), then: {}, was: {}, moves: {}
    };
    for (const win of ["week", "month", "quarter"]) {
      const old = past[win]?.get(c.id);
      if (!old) continue;
      c.then[win] = old;
      c.was[win] = toPence(num(old.avg7));
      c.moves[win] = judgeMove(now, old);
    }
    all.push(c);
    // Counted in its era's line, but shown nowhere: its page is another card's.
    if (!plain.has(c.id)) continue;
    cards.push(c);
    const w = c.moves.week;
    if (w && !w.ok && w.pct != null && Math.abs(w.pct) >= 0.25 &&
        Math.max(eur, num(c.then.week.avg7) || 0) >= BOARD_FLOOR) refused.push(c);
  }

  const boards = {};
  for (const lane of ["all", ...Object.keys(LANES)]) {
    const mine = lane === "all" ? cards : cards.filter((c) => c.lane === lane);
    boards[lane] = { dear: dearest(mine) };
    for (const win of ["week", "month"]) boards[lane][win] = { up: board(mine, win, 1), down: board(mine, win, -1) };
  }

  const index = {};
  for (const lane of Object.keys(LANES)) {
    const ids = new Set(all.filter((c) => c.lane === lane).map((c) => c.id));
    index[lane] = indexSeries(new Map([...series].filter(([id]) => ids.has(id))), dates);
  }

  const sleepers = spread(cards.filter(isSleeper).sort((a, b) => b.moves.quarter.pct - a.moves.quarter.pct))
    .map((c) => ({ ...entry(c, c.moves.quarter.pct, c.was.quarter), steps: [c.was.quarter, c.was.month, c.was.week, c.pence] }));

  const artists = groupBy(cards, "artist", 3).filter(([, l]) => l.length >= 8)
    .map(([n, l]) => summarise(n, l)).sort((a, b) => b.totalPence - a.totalPence);
  const sets = groupBy(cards, "set", 3).filter(([, l]) => l.length >= 10)
    .map(([n, l]) => ({ ...summarise(n, l), lane: l[0].lane, released: l[0].released }))
    .sort((a, b) => (b.month ?? -9) - (a.month ?? -9));

  const why = {};
  for (const c of refused) why[c.moves.week.why] = (why[c.moves.week.why] || 0) + 1;

  return {
    snapshot: {
      asOf, rate, windows, floorPence: toPence(BOARD_FLOOR),
      counts: { cards: cards.length, copies: all.length - cards.length, judged: cards.filter((c) => c.moves.week?.ok).length, refused: refused.length, why },
      boards, index, sleepers, artists, sets,
      refused: refused.sort((a, b) => Math.abs(b.moves.week.pct) - Math.abs(a.moves.week.pct)).slice(0, 12)
        .map((c) => ({ ...entry(c, c.moves.week.pct, c.was.week), why: WHY[c.moves.week.why] }))
    },
    // One row a card, for the pages that list and filter cards.
    cards: cards.filter((c) => c.eur >= 1).map((c) => ({
      cardmarket_id: c.id, q: c.q, name: c.name, number: c.number, set_name: c.set, set_slug: c.setSlug,
      rarity: c.rarity || null, image: c.image, artist: c.artist, artist_slug: c.artist ? slugify(c.artist) : null,
      lane: c.lane, released: c.released, pence: c.pence, low_pence: toPence(num(c.now.low)),
      week_pct: c.moves.week?.ok ? round(c.moves.week.pct) : null,
      month_pct: c.moves.month?.ok ? round(c.moves.month.pct) : null,
      quarter_pct: c.moves.quarter?.ok ? round(c.moves.quarter.pct) : null,
      as_of: asOf
    }))
  };
}

export default { buildMarket, windowDates, indexDates, isBoardCard, plainCards, isSleeper, guideEur, BOARD_FLOOR };
