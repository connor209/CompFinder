/**
 * A card's eBay UK sales as one figure a week, for the collection's chart.
 *
 * Each week is the middle of the last three weeks' sales, or of the last three
 * sales when it sold less than that. Under three sales so far says nothing.
 *
 * Only the SHAPE of this is drawn (see `worthOverTime`). A card's price today is
 * worked out over up to 90 days, so it isn't the middle of its latest few sales:
 * on 3,909 cards it was 16% above on average, and joining the two would have shown
 * nearly every collection jumping up in its last week.
 */
const DAY = 86400000;
const NEED = 3, RECENT = 21 * DAY;
/** Past two and a half times the newest week it's a bad sale, as in since.js. */
const TOO_FAR = 2.5;
export const GUIDE_WEEKS = 17; // the guide's history is kept for 120 days
const FIRST = Date.parse("2026-12-29"); // the sweeps began, with 90 days of sales behind them

/** How many weeks can be drawn: 13 to begin with, one more each week up to the guide's own limit. */
export const weeksToDraw = (now = Date.now()) => Math.min(GUIDE_WEEKS, 13 + Math.max(0, Math.floor((now - FIRST) / (7 * DAY))));

const middle = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

/** `sales` [{ id, on: "2026-12-01", pence }] against `dates`: [pence|null], or null when there are too few. */
export function weeklyFrom(sales, dates) {
  const once = [...new Map(sales.map((s) => [`${s.id}|${s.on}`, s])).values()].map((s) => ({ t: Date.parse(s.on), pence: s.pence })).sort((a, b) => a.t - b.t);
  const out = dates.map((d) => {
    const at = Date.parse(d), upTo = once.filter((s) => s.t <= at), recent = upTo.filter((s) => s.t > at - RECENT);
    if (upTo.length < NEED) return null;
    return middle((recent.length >= NEED ? recent : upTo.slice(-NEED)).map((s) => s.pence));
  });
  const last = out.at(-1);
  if (!last || out.filter(Boolean).length < 2) return null;
  return out.map((v) => (v && (v > last * TOO_FAR || v * TOO_FAR < last) ? null : v));
}
