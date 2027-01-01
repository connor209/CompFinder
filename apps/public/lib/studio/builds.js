/**
 * A price build: which cards the daily eBay lookups go on. Read by the Studio
 * and by scripts/track-sold.mjs, so what the screen promises is what gets run.
 * No imports, so the browser can have it.
 */

/** English eras by release date. A set belongs to the last one it isn't older than. */
export const ERAS = [
  ["mega", "Mega Evolution", "2025-09-25"], ["sv", "Scarlet & Violet", "2023-03-31"], ["swsh", "Sword & Shield", "2019-11-15"],
  ["sm", "Sun & Moon", "2017-02-01"], ["xy", "XY", "2013-10-12"], ["bw", "Black & White", "2011-03-01"], ["hgss", "HeartGold & SoulSilver", "2010-02-01"],
  ["dp", "Diamond & Pearl", "2007-05-01"], ["ex", "EX series", "2003-07-01"], ["wotc", "Wizards (vintage)", "1996-01-01"]
];
export const eraOf = (released) => ERAS.find(([, , from]) => released && released >= from)?.[0] || null;

/** Every set we have, now and later. Kept in a build's `eras`. */
export const EVERY = "all";
/** A build can take only the dearest few of each set. */
export const PER_SETS = [10, 20, 30];
export const FLOORS = [100, 200, 500, 1000, 2000, 5000];
/** Requests a day, and how many of those go on the fastest sellers. */
export const DAILY_LIMIT = 260, BUSY = 100;
/** A weekly look, or one we can use in a post, is this fresh. The job runs a week apart, give or take. */
export const FRESH_DAYS = 8;
const DAY = 86400000;

/** Each card with its place in its own set, dearest first: what "the 20 dearest" is counted by. */
export function rankCards(cards) {
  const at = new Map();
  return [...cards].sort((a, b) => b.pence - a.pence || a.id - b.id).map((c) => { const rank = (at.get(c.set_slug) || 0) + 1; at.set(c.set_slug, rank); return { ...c, rank }; });
}
export const inBuild = (b, c) => c.pence >= b.min_pence && !!c.q && (!b.per_set || c.rank <= b.per_set) && ((b.eras.includes(EVERY) && !!c.set_slug) || b.sets.includes(c.set_slug) || b.eras.includes(eraOf(c.released)));

/** Has this build got what it wanted from a card? A one-off takes a look from the week before it was started. */
export function hasLook(b, lookedAt, now = Date.now()) {
  if (!lookedAt) return false;
  const at = new Date(lookedAt).getTime();
  return b.repeat === "once" ? at >= new Date(b.created_at).getTime() - 7 * DAY : now - at < FRESH_DAYS * DAY;
}

/** What it takes: requests for one pass, a month of it, and days to get round once. */
export function costOf(cards, repeat) {
  return { pass: cards, month: repeat === "weekly" ? Math.round((cards * 30) / 7) : null, days: Math.ceil(cards / (DAILY_LIMIT - BUSY)) };
}

/** Off the wire, or null with nothing to build. `sets` is the sets we have. */
export function cleanBuild(raw, sets) {
  const known = new Set(sets.map((s) => s.slug)), list = (v) => (Array.isArray(v) ? [...new Set(v.map(String))] : []);
  const every = list(raw?.eras).includes(EVERY), per = PER_SETS.includes(raw?.per_set) ? raw.per_set : null;
  const eras = every ? [EVERY] : list(raw?.eras).filter((k) => ERAS.some(([e]) => e === k)), slugs = every ? [] : list(raw?.sets).filter((s) => known.has(s)).slice(0, 60);
  if (!eras.length && !slugs.length) return null;
  const auto = every ? ["Every set"] : [...ERAS.filter(([k]) => eras.includes(k)).map(([, l]) => l), ...slugs.map((s) => sets.find((x) => x.slug === s).name)];
  const name = String(raw?.name || "").normalize("NFKC").replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 60)
    || (per ? `Top ${per}: ` : "") + (auto.length > 3 ? `${auto.slice(0, 2).join(", ")} and ${auto.length - 2} more` : auto.length > 1 ? `${auto.slice(0, -1).join(", ")} and ${auto.at(-1)}` : auto[0]);
  return { name, eras, sets: slugs, min_pence: FLOORS.includes(raw?.min_pence) ? raw.min_pence : 500, repeat: raw?.repeat === "once" ? "once" : "weekly", ...(per ? { per_set: per } : {}) };
}

/** A price the set sweep passed on (handOn() in scripts/lib/bulk-sold.mjs, which stamps it with this second). It is the raw card's alone: the PSA 10 beside it is from an older look. */
export const rawOnly = (lookedAt) => new Date(lookedAt).toISOString().slice(11, 19) === "23:59:59";

/** How far a build has got. `cards` come from rankCards(), and `state` is card id to { looked_at, tried_at, pence }. */
export function progressOf(b, cards, state, now = Date.now()) {
  const mine = cards.filter((c) => inBuild(b, c));
  let done = 0, priced = 0, failed = 0;
  for (const c of mine) {
    const s = state.get(c.id);
    if (hasLook(b, s?.looked_at, now)) { done++; if (s.pence != null) priced++; } else if (s?.tried_at) failed++;
  }
  return { cards: mine.length, done, priced, failed };
}
