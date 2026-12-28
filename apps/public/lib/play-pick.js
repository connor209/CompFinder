/**
 * Picks the pairs for Higher or Lower. Runs in the morning job, never on a
 * visit: prices are looked up again through the day, so a page that picked for
 * itself would change the game halfway through somebody's score. The job writes
 * the next days' games with the prices in them, and a day that has started is
 * never written again.
 */
import { priceOf } from "./set-board.js";
import { ROUNDS, addDays, gameOn, londonDay } from "./play.js";

/** Stricter than a set page: one wrong price there is a line in a list, here it is the answer. */
export const MIN_UK_SALES = 8, MAX_DAYS = 14, MIN_PENCE = 500, FAR = 3;
/** Under 1.25 times is a coin toss and over 3 is no question. */
export const CLOSE = 1.25, WIDE = 3;
/** Days written ahead, so a morning the job fails doesn't cost a game, and days a card is rested for. */
export const AHEAD = 2, REST = 14;
/** So a game isn't five pairs of £6 cards, which most of the cards are. */
const BANDS = [[500, 1500], [1500, 4000], [4000, 12000], [12000, Infinity]];

/** Every card we would stake an answer on, by id. `items` are post_items rows, `looks` id to its sold_cards row. */
export function playable(items, looks, now = Date.now()) {
  const byQ = new Map();
  // Cardmarket lists some cards twice, and both are priced from the same sales.
  for (const x of [...items].sort((a, b) => a.id - b.id)) {
    const look = looks.get(x.id);
    if (!look || !x.q || byQ.has(x.q) || !x.name || !/^https:\/\//.test(x.image || "") || !(x.pence > 0)) continue;
    const p = priceOf(x, look, now), off = p && p.pence / x.pence;
    if (!p || look.uk_pence !== look.pence || !(look.uk_used >= MIN_UK_SALES) || p.pence < MIN_PENCE || off > FAR || off < 1 / FAR || now - Date.parse(look.looked_at) > MAX_DAYS * 86400000) continue;
    byQ.set(x.q, { id: x.id, q: x.q, name: x.name, number: x.number || null, set: x.set_name || null, image: x.image, pence: p.pence, used: p.used, at: String(look.looked_at).slice(0, 10) });
  }
  return [...byQ.values()];
}

/** The same numbers for the same day, on any machine. */
function dice(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffled = (xs, roll) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const apart = (a, b) => Math.max(a.pence, b.pence) / Math.min(a.pence, b.pence);

/** One day's five pairs, widest gap first so it gets harder, or null when there aren't five fair ones. */
export function pickDay(day, cards, resting = new Set()) {
  const roll = dice(`higher or lower ${day}`), left = new Map(cards.filter((c) => !resting.has(c.id)).sort((a, b) => a.id - b.id).map((c) => [c.id, c]));
  const bands = shuffled([...BANDS, BANDS[Math.floor(roll() * BANDS.length)]], roll), rounds = [];
  for (const [from, to] of bands.slice(0, ROUNDS)) {
    const mixed = shuffled(left.values(), roll), here = (c) => c.pence >= from && c.pence < to;
    // No fair pair in this price range is no reason to have four rounds.
    for (const a of [...mixed.filter(here), ...mixed.filter((c) => !here(c))]) {
      const b = mixed.find((c) => c.id !== a.id && apart(a, c) >= CLOSE && apart(a, c) <= WIDE);
      if (!b) continue;
      rounds.push(roll() < 0.5 ? [a, b] : [b, a]);
      left.delete(a.id); left.delete(b.id);
      break;
    }
  }
  return rounds.length === ROUNDS ? { day, rounds: rounds.sort((x, y) => apart(...y) - apart(...x)) } : null;
}

/**
 * What to save: past games as they were (for resting cards), today's exactly as
 * it was if it has one, and the days after it picked afresh, since nobody has
 * seen those and this morning's prices are better.
 */
export function planGames(before, cards, now = Date.now()) {
  const today = londonDay(now), was = Array.isArray(before?.days) ? before.days : [];
  const days = was.filter((d) => d.day >= addDays(today, -REST) && (d.day < today || (d.day === today && gameOn(before, today))));
  for (let i = 0; i <= AHEAD; i++) {
    const day = addDays(today, i);
    if (days.some((d) => d.day === day)) continue;
    const resting = new Set(days.flatMap((d) => d.rounds.flat().map((c) => c.id)));
    const game = pickDay(day, cards, resting) || pickDay(day, cards) || gameOn(before, day);
    if (game) days.push(game);
  }
  return { days };
}
