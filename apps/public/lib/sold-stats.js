/**
 * What a card's counted sales say beyond the price: what most people paid,
 * which way it is going, and the line through the chart. Everything is worked
 * out from the same sales the price is (derive() in use-card.js).
 */
const DAY = 86400000;
export const dayOf = (t) => Math.floor(t / DAY);

const middle = (nums) => {
  const s = [...nums].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/** What most buyers paid: the range with the lowest and highest fifth taken off. Null under five sales. */
export function mostPaid(sales) {
  const s = sales.map((x) => x.pence).filter((p) => p > 0).sort((a, b) => a - b);
  if (s.length < 5) return null;
  const cut = Math.floor(s.length / 5);
  const lo = s[cut], hi = s[s.length - 1 - cut];
  return hi > lo ? { lo, hi } : null;
}

/**
 * The last 30 days against the sales before them. Needs four sales on each
 * side: two sales either way is one buyer's mood, not a move. The front page
 * asks for more (lib/market/sold-board.js).
 */
export function soldMove(sales, now = Date.now(), min = 4) {
  const dated = sales.filter((s) => s.t && s.pence > 0);
  const recent = dated.filter((s) => now - s.t <= 30 * DAY), before = dated.filter((s) => now - s.t > 30 * DAY);
  if (recent.length < min || before.length < min) return null;
  const was = middle(before.map((s) => s.pence)), is = middle(recent.map((s) => s.pence));
  return { pct: is / was - 1, was, is };
}

/**
 * The line on the chart, one point a day: the middle of every sale within four
 * days, or the five nearest where a card sells more slowly than that. eBay only
 * gives the day a card sold, so a point for every sale drew straight up and
 * down wherever a day had several, and the middle of five swung about on a card
 * selling daily. Null under five sales, where a line would be drawing a trend
 * through three buyers.
 */
export function middleLine(sales) {
  const s = sales.filter((x) => x.t && x.pence > 0).sort((a, b) => a.t - b.t);
  if (s.length < 5) return null;
  return [...new Map(s.map((x) => [dayOf(x.t), x.t])).values()].map((t) => {
    const near = [...s].sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
    const n = Math.max(5, near.filter((x) => Math.abs(x.t - t) <= 4 * DAY).length);
    return { t, pence: middle(near.slice(0, n).map((x) => x.pence)) };
  });
}

/**
 * Sales so far off the others that drawing them presses the rest flat: under
 * half, or over 1.6 times, the middle of the seven sales nearest in time. By
 * date, so a card that is really climbing keeps its newest sales. For the chart
 * only: they still count towards the price and stay in the list. Nothing is odd
 * under eight sales, or when over a fifth of them would be, because then that
 * spread is what the card does.
 */
export function splitOdd(sales) {
  const s = sales.filter((x) => x.t && x.pence > 0).sort((a, b) => a.t - b.t);
  if (s.length < 8) return { drawn: s, odd: [] };
  const odd = new Set(s.filter((x) => {
    const near = s.filter((o) => o !== x).sort((a, b) => Math.abs(a.t - x.t) - Math.abs(b.t - x.t)).slice(0, 7);
    const mid = middle(near.map((o) => o.pence));
    return x.pence < mid / 2 || x.pence > mid * 1.6;
  }));
  if (odd.size > s.length / 5) return { drawn: s, odd: [] };
  return { drawn: s.filter((x) => !odd.has(x)), odd: [...odd] };
}

export default { splitOdd, mostPaid, soldMove, middleLine };
