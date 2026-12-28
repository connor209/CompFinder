/**
 * Higher or Lower: the day, the score, the run of days and the words to share.
 * Pure and safe in a browser. The picking is play-pick.js, which only the
 * morning job uses.
 *
 * What somebody picked is kept on their own device and nowhere else.
 */
export const ROUNDS = 5;
const KEY = "lc-play", DAY = 86400000, IS_DAY = /^\d{4}-\d\d-\d\d$/;

/** The day in London, whatever clock the visitor or the server is on. */
export const londonDay = (now = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const shortDay = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const okCard = (c) => c && Number.isInteger(c.id) && c.pence > 0 && c.used > 0 && !!c.name && !!c.q && /^https:\/\//.test(c.image || "") && IS_DAY.test(c.at || "");
/** That day's game off the saved row, or null. A game with anything missing is no game. */
export function gameOn(payload, day) {
  const g = payload?.days?.find?.((d) => d?.day === day);
  if (!g || g.rounds?.length !== ROUNDS || !g.rounds.every((r) => r?.length === 2 && r.every(okCard) && r[0].pence !== r[1].pence)) return null;
  return { day, rounds: g.rounds };
}

/** Which of the two sold for more: 0 is the one on the left. */
export const winner = ([a, b]) => (a.pence > b.pence ? 0 : 1);
export const scoreOf = (game, picks) => game.rounds.filter((r, i) => picks[i] === winner(r)).length;
/** "1.6 times as much", or "2 times": never "2.0". */
export const timesMore = ([a, b]) => String(Math.round((Math.max(a.pence, b.pence) / Math.min(a.pence, b.pence)) * 10) / 10);

const count = (n) => (Number.isInteger(n) && n > 0 && n < 100000 ? n : 0);
/** What was saved, with anything we can't use dropped. */
export function clean(s) {
  const day = IS_DAY.test(s?.day || "") ? s.day : null, last = IS_DAY.test(s?.last || "") ? s.last : null, streak = last ? count(s.streak) : 0;
  const picks = day && Array.isArray(s.picks) ? s.picks.slice(0, ROUNDS) : [], bad = picks.findIndex((p) => p !== 0 && p !== 1);
  return { day, picks: bad < 0 ? picks : picks.slice(0, bad), last, streak, best: Math.max(count(s?.best), streak) };
}
export const picksFor = (s, day) => (s.day === day ? s.picks : []);

/**
 * One more pick. The run of days goes up on the last pair, once a day, and a
 * missed day starts it again. A tab left open since an earlier day than the
 * one already saved changes nothing.
 */
export function addPick(s, day, pick) {
  if (s.day && day < s.day) return s;
  const picks = picksFor(s, day);
  if (picks.length >= ROUNDS) return s;
  const next = { ...s, day, picks: [...picks, pick] };
  if (next.picks.length < ROUNDS || s.last === day) return next;
  const streak = s.last === addDays(day, -1) ? s.streak + 1 : 1;
  return { ...next, last: day, streak, best: Math.max(s.best, streak) };
}

export function readPlay() { try { return clean(JSON.parse(localStorage.getItem(KEY) || "null")); } catch { return clean(null); } }
/** False when the browser won't keep it, so the page can say so. */
export function writePlay(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; } }

const SAID = ["None. That takes some doing.", "One. The other four send their regards.", "Two. A coin would have done about the same.", "Three. More right than wrong, just.", "Four. So close it hurts.", "All five. You\u2019ve done this before."];
export const verdictFor = (score) => SAID[score];
export const shareText = (day, score, streak) => `Last Comp Higher or Lower, ${shortDay(day)}: ${score}/${ROUNDS}${streak > 1 ? `, ${streak} days in a row` : ""}`;
