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

/** Copies for sale near enough the average for the average to be one condition's price. */
const backed = (p) => {
  const avg = pos(p?.avg7), low = pos(p?.low);
  return !!(avg && low && low >= avg * MIXED && low <= avg * 2);
};

/**
 * An era as one line: 100 on the first date, then how its cards have moved.
 *
 * Only cards worth `floor` on the FIRST date. Picking them by today's price
 * would choose the winners and then report that they won.
 *
 * A card counts on a date only if the copies for sale back its average up on
 * that date AND on the first one: the same rule at both ends, so it can't lean
 * the line either way. Without it, vintage rose 41% in October 2026 and fell
 * back again while the cheapest copies never moved. A Skyridge Ho-Oh "went"
 * from €1,244 to €8,873 with copies on sale at €85.
 *
 * Ratios are averaged as multiples (logs), or a card that doubles and halves
 * back would count as a gain. The trim keeps one bad average out.
 *
 * A date with under half the cards of the fullest one is left out: that is a
 * night the prices were only partly saved, not a market. On 28 December 2026 the
 * modern line went from 602 cards to 119 and "rose" 11 points in a day.
 *
 * `series` is Map(id -> Map(date -> { avg7, low })), dates oldest first.
 */
export function indexSeries(series, dates, { floor = 20, min = 25 } = {}) {
  const basket = [...series.values()].filter((p) => backed(p.get(dates[0])) && pos(p.get(dates[0]).avg7) >= floor);
  let size = 0;
  const every = dates.map((date) => basket.filter((p) => backed(p.get(date))).map((p) => Math.log(p.get(date).avg7 / p.get(dates[0]).avg7)));
  // The first date is the basket itself, so it is always the fullest.
  const enough = Math.max(min, basket.length / 2);
  const points = dates.map((date, i) => {
    const moves = every[i];
    if (moves.length < enough) return null;
    size = moves.length;
    return { date, value: Math.round(Math.exp(trimmedMean(moves)) * 1000) / 10 };
  });
  // No first point means no 100 to measure from.
  return points[0] && points.filter(Boolean).length > 1 ? { size, points: points.filter(Boolean) } : null;
}

/** How far a line has come in the last four weeks, by date: a missed night must not make it five. */
export function fourWeeks(index) {
  const pts = index?.points || [];
  const last = pts.at(-1);
  const d = last && pickDate(pts.map((p) => p.date), last.date, 28, 4);
  return d ? last.value / pts.find((p) => p.date === d).value - 1 : null;
}

/**
 * The days that were saved whole. `counts` is Map(date -> how many of our cards
 * had a price that day). A day with under 90% of the best one was cut short:
 * whole ones have stayed within 3% of each other since August 2026.
 */
export function wholeDays(counts, share = 0.9) {
  const most = Math.max(0, ...counts.values());
  return new Set([...counts].filter(([, n]) => n >= most * share).map(([d]) => d));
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

export default { WHY, judgeMove, wholeDays, trimmedMean, indexSeries, fourWeeks, pickDate };
