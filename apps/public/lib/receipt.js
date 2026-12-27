/**
 * The till receipt on a card page, and what Maggie says beside the price.
 *
 * Every line is counted off the same sales the price was worked out from
 * (derive() in use-card.js), so it adds up: the sales listed plus "more sales"
 * is the number counted, and the "left out" lines come to the number excluded.
 */
const LISTED = 4, REASONS = 3, DAY = 86400000;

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

export function receipt({ sales = [], exclusions = [], excludedCount = 0 }) {
  const listed = sales.length <= LISTED + 1 ? sales : sales.slice(0, LISTED);
  const rest = sales.slice(listed.length);
  const prices = rest.map((s) => s.pence);
  const reasons = exclusions.length <= REASONS + 1 ? exclusions : exclusions.slice(0, REASONS);
  const named = reasons.reduce((n, r) => n + r.n, 0);
  return {
    listed,
    more: rest.length ? { n: rest.length, lo: Math.min(...prices), hi: Math.max(...prices) } : null,
    leftOut: reasons,
    leftOutOther: Math.max(0, excludedCount - named)
  };
}

export default { mostPaid, soldMove, receipt };
