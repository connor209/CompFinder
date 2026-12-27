/**
 * What a card's counted sales say beyond the price: what most people paid,
 * which way it is going, and the line through the chart. Everything is worked
 * out from the same sales the price is (derive() in use-card.js).
 */
const DAY = 86400000;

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
 * side: two sales either way is one buyer's mood, not a move.
 */
export function soldMove(sales, now = Date.now()) {
  const dated = sales.filter((s) => s.t && s.pence > 0);
  const recent = dated.filter((s) => now - s.t <= 30 * DAY), before = dated.filter((s) => now - s.t > 30 * DAY);
  if (recent.length < 4 || before.length < 4) return null;
  const was = middle(before.map((s) => s.pence)), is = middle(recent.map((s) => s.pence));
  return { pct: is / was - 1, was, is };
}

/**
 * The line on the chart: at each sale, the middle of that sale and the two
 * either side. Null under five sales, where a line would be drawing a trend
 * through three buyers.
 */
export function middleLine(sales) {
  const s = sales.filter((x) => x.t && x.pence > 0).sort((a, b) => a.t - b.t);
  if (s.length < 5) return null;
  return s.map((x, i) => ({ t: x.t, pence: middle(s.slice(Math.max(0, i - 2), i + 3).map((y) => y.pence)) }));
}

export default { mostPaid, soldMove, middleLine };
