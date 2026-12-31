/**
 * How sealed product has moved, era by era, off Cardmarket's European prices.
 *
 * Cardmarket gives sealed no weekly average, only a trend, and on something that
 * sells a few times a month the trend runs away: Diamond & Pearl's was up 55% in
 * three months while the cheapest boxes on sale were up 9%. So an era's move is
 * worked out twice, on the trend and on the cheapest one for sale, and the
 * SMALLER of the two is the answer. If they point opposite ways it is no move.
 *
 * Pure. scripts/build-post-items.mjs runs it each morning and saves the result.
 */
import { ERAS } from "../eras.js";
import { trimmedMean } from "./signals.js";

/** Where it is saved in post_facets. */
export const SEALED_ERAS_ROW = 10;
/** Under this many products an era gets no figure. */
export const MIN_PRODUCTS = 20;
/** Only things worth this much on the FIRST day: picking by today's price would pick the winners. */
export const FLOOR = 10;

const pos = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
/** The cheapest on sale is near enough the trend for both to be the same thing. */
const sane = (p) => { const t = pos(p?.trend), l = pos(p?.low); return !!(t && l && l >= t * 0.3 && l <= t * 3); };

/** Two moves into one: the smaller, or none when they disagree. Both are logs. */
export const cautious = (a, b) => (a * b <= 0 ? 0 : Math.abs(a) < Math.abs(b) ? a : b);

/** The move of a group between two days, { pct, n }, or null on too few. `days` is a product's Map(date -> { trend, low }). */
export function groupMove(products, from, to, min = MIN_PRODUCTS, basket = null) {
  const mine = (basket || tradedBetween(products, from, to)).filter((days) => sane(days.get(to)));
  if (mine.length < min) return null;
  const by = (k) => trimmedMean(mine.map((days) => Math.log(days.get(to)[k] / days.get(from)[k])));
  return { pct: Math.exp(cautious(by("trend"), by("low"))) - 1, n: mine.length };
}

/** An unchanged trend is something nobody bought, which says nothing about the price. */
export const tradedBetween = (products, from, to) => products.filter((days) => sane(days.get(from)) && days.get(from).trend >= FLOOR && sane(days.get(to)) && days.get(from).trend !== days.get(to).trend);

/**
 * `products` is [{ era, days }]. `month` and `quarter` are the days to measure
 * from (either may be null) and `dates` every day we hold, oldest first.
 * Every era comes back, so a page can say which had too few.
 */
export function sealedEras(products, { dates, asOf, month, quarter }) {
  return ERAS.map((e) => {
    const mine = products.filter((p) => p.era === e.key).map((p) => p.days), now = (from) => (from ? groupMove(mine, from, asOf) : null);
    const m = now(month), q = now(quarter), out = { key: e.key, month: m && round(m.pct), quarter: q && round(q.pct), n: (q || m)?.n || 0, points: [] };
    if (q) {
      // One group of products all the way, so the line ends on the figure beside it.
      const basket = tradedBetween(mine, quarter, asOf);
      out.points = [{ date: quarter, value: 100 }, ...dates.filter((d) => d > quarter && d <= asOf).map((date) => { const at = groupMove(mine, quarter, date, Math.max(MIN_PRODUCTS, basket.length / 2), basket); return at && { date, value: Math.round((1 + at.pct) * 1000) / 10 }; }).filter(Boolean)];
    }
    return out;
  });
}
const round = (v) => Math.round(v * 1e4) / 1e4;
