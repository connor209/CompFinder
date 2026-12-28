/**
 * Who gets the price lookups. SoldComps sells a fixed number a month, and our own
 * jobs would happily use them all. Visitors come first: every day left in the month
 * keeps some back for them, and what our jobs may use is worked out from what is
 * really left, so it grows again when nobody has needed it.
 *
 * Pure, so scripts/check-budget.mjs can pin it. SoldComps does the counting.
 */
export const HELD_A_DAY = 100;   // kept back for visitors, each day left in the month
export const SHARE = 0.25;       // the most visitors may use in one day, of what's left
export const UNKNOWN_DAY = 300;  // the most they may use when we can't see what's left
export const KEPT_DAYS = 35;     // a price this old beats no price, as on the card pages
const DAY = 86400000;

/** SoldComps' /usage answer, or null for anything we can't read as a number. */
export function readUsage(json) {
  const u = json?.usage, num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  const limit = num(u?.limit), remaining = num(u?.remaining), reset = Date.parse(u?.reset_at);
  if (limit == null || remaining == null || !Number.isFinite(reset)) return null;
  return { limit, left: remaining + (num(json.credits?.balance) || 0), resetAt: new Date(reset).toISOString() };
}

export const daysLeft = (usage, now = Date.now()) => Math.max(1, Math.ceil((Date.parse(usage.resetAt) - now) / DAY));

/** How many our own jobs may use today, up to `most`. We carry on as before when we can't see what's left. */
export function ours(usage, most, now = Date.now()) {
  if (!usage) return most;
  const days = daysLeft(usage, now);
  return Math.max(0, Math.min(most, Math.floor((usage.left - HELD_A_DAY * days) / days)));
}

/** What tonight's posts, or a run somebody asked for by hand, may use: all but one day's worth. */
export const atMost = (usage, most) => (usage ? Math.max(0, Math.min(most, usage.left - HELD_A_DAY)) : most);

/** The most visitors may use today. `today` is how many they already have. */
export function visitorDay(usage, today = 0, now = Date.now()) {
  if (!usage) return UNKNOWN_DAY;
  return Math.floor((usage.left + today) * Math.max(SHARE, 1 / daysLeft(usage, now)));
}

/**
 * "open": look things up as usual.
 * "tight": past half the day's share. Prices we hold are used, and nobody waits on
 *          what's for sale, so what is left goes on cards we have never priced.
 * "full":  nothing more is spent today.
 */
export function visitorMode(usage, today = 0, now = Date.now()) {
  if (usage && usage.left < 1) return "full";
  const most = visitorDay(usage, today, now);
  return today > most ? "full" : today > most / 2 ? "tight" : "open";
}

/** The day visitors' lookups are counted under, and the name they're counted by. No visitor is in it. */
export const VISITORS = "visitors";
export const dayStart = (now = Date.now()) => new Date(Math.floor(now / DAY) * DAY).toISOString();
