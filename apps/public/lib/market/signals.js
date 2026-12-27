/**
 * Did this card's price actually move?
 *
 * Cardmarket's daily file is averages of whatever sold under a product, every
 * language and condition together, and one mis-filed sale is enough to swing
 * a cheap card by hundreds of percent. On 26 Dec 2026 the raw biggest riser
 * list had Doduo up 323% with copies on sale for 13p, and the faller list was
 * led by a Fire Energy "down 99%". A movers page built on that is a list of
 * errors, so a move here has to be backed by the numbers beside it.
 *
 * WHAT IS COMPARED: the average of the last seven days' sales against the same
 * average from the earlier date. The two windows never overlap.
 *
 * Every refusal carries a reason a visitor can read, because the refused ones
 * are shown too: "moves we didn't count" is the working behind the board.
 *
 * All prices in euros as published. Pure: no database, no clock.
 */

/** Reasons a move is refused, in the visitor's words. */
export const WHY = {
  nodata: "Not enough price history yet",
  unlisted: "None for sale, so there's nothing to check the price against",
  onesale: "The whole month's average is a single sale",
  cheapcopies: "Copies are still on sale for a fraction of the new price",
  played: "Could just be played copies selling, not the price falling",
  notcheaper: "Nobody is actually selling one at the new, lower price",
  trend: "The longer trend doesn't agree",
  latest: "The most recent sales don't agree",
  oddbase: "The earlier price was the odd one out",
  huge: "Nearly always a mistake: more than two and a half times the old price",
  toobig: "Too big a jump, with asking prices that haven't followed"
};

/** Cheapest copy as a share of the average, below which conditions are mixed. */
const MIXED = 0.3;

const pos = (v) => (v != null && Number(v) > 0 ? Number(v) : null);
const between = (v, lo, hi) => v >= lo && v <= hi;

/**
 * { pct, ok, why } for one card between two dates.
 * `now` { avg1, avg7, avg30, low, trend }, `then` { avg7, low, trend }.
 */
export function judgeMove(now, then) {
  const n7 = pos(now?.avg7), t7 = pos(then?.avg7);
  if (!n7 || !t7) return { pct: null, ok: false, why: "nodata" };
  const pct = n7 / t7 - 1;
  const no = (why) => ({ pct, ok: false, why });

  const low = pos(now.low), thenLow = pos(then.low);
  const trend = pos(now.trend), thenTrend = pos(then.trend);
  const n1 = pos(now.avg1), n30 = pos(now.avg30);

  if (!low) return no("unlisted");
  if (n1 && n30 && n1 === n7 && n7 === n30) return no("onesale");
  // The earlier average has to have been sane itself, or the "move" is just
  // that day's oddity washing out.
  if (thenTrend && !between(t7 / thenTrend, 0.55, 1.8)) return no("oddbase");
  if (trend && !between(n7 / trend, 0.55, 1.8)) return no("trend");

  // Small wobbles are the market breathing. Nothing below applies to them.
  if (Math.abs(pct) < 0.03) return { pct, ok: true, why: null };

  // One product is every condition at once. Where the cheapest copy is a
  // fraction of the average, the average moves with whichever condition sold
  // that week, and Near Mint hasn't necessarily gone anywhere.
  if (low < Math.max(n7, t7) * MIXED) return no(pct > 0 ? "cheapcopies" : "played");
  // The slower trend and the newest sales each have to have come at least a
  // quarter of the way too, measured from the old price to the new one.
  const along = (v) => (v - t7) / (n7 - t7);
  if (trend && along(trend) < 0.25) return no("trend");
  if (n1 && along(n1) < 0.25) return no("latest");

  if (pct > 0) {
    if (trend && thenTrend && trend < thenTrend) return no("trend");
    // The bigger the jump, the further asking prices have to have followed.
    // Asking prices can follow a mistake too: that Bayleef is a £45 prerelease
    // at best, and Cardmarket had it at £160 with the cheapest copy doubled.
    if (pct > 1.5) return no("huge");
    if (pct > 0.8 && !(thenLow && low >= thenLow * (1 + pct / 3))) return no("toobig");
  } else {
    if (low > n7 * 1.2) return no("notcheaper");
    if (trend && thenTrend && trend > thenTrend) return no("trend");
    if (pct < -0.5 && !(thenLow && low <= thenLow * 0.8)) return no("toobig");
  }
  return { pct, ok: true, why: null };
}

/** The mean with the wildest `cut` share taken off each end. */
export function trimmedMean(values, cut = 0.15) {
  const s = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!s.length) return null;
  const drop = Math.floor(s.length * cut);
  const kept = s.slice(drop, s.length - drop);
  return kept.reduce((a, b) => a + b, 0) / kept.length;
}

/**
 * An era as one line: 100 on the first date, then how the basket has moved.
 *
 * The basket is fixed by what the cards were worth on the FIRST date. Picking
 * it by today's price would choose the cards that went up and then report that
 * they went up. Each card counts once whatever it costs, so one £5,000 card
 * can't be the whole index, and the trim keeps one bad average out of it.
 *
 * `series` is Map(id -> Map(date -> avg7)), dates oldest first.
 */
export function indexSeries(series, dates, { size = 150, floor = 20, min = 25 } = {}) {
  const base = dates[0];
  const basket = [...series.entries()]
    .map(([id, points]) => ({ id, points, start: pos(points.get(base)) }))
    .filter((c) => c.start && c.start >= floor)
    .sort((a, b) => b.start - a.start || a.id - b.id)
    .slice(0, size);
  if (basket.length < min) return null;
  const out = dates.map((date) => {
    const ratios = basket.map((c) => pos(c.points.get(date))).map((v, i) => (v ? v / basket[i].start : NaN));
    const mean = trimmedMean(ratios);
    return mean == null ? null : { date, value: Math.round(mean * 1000) / 10 };
  }).filter(Boolean);
  return out.length < 2 ? null : { size: basket.length, points: out };
}

/** The day we hold that is nearest at-or-before `daysAgo`, within `slack` days. */
export function pickDate(dates, asOf, daysAgo, slack = 5) {
  const day = 86400000;
  const target = Date.parse(asOf) - daysAgo * day;
  let best = null;
  for (const d of dates) {
    const off = Math.abs(Date.parse(d) - target);
    if (off <= slack * day && (!best || off < best.off)) best = { d, off };
  }
  return best ? best.d : null;
}

export default { WHY, judgeMove, trimmedMean, indexSeries, pickDate };
