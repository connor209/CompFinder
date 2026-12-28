/** Higher or Lower: which cards may be an answer, that a started game never changes, and the run of days. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROUNDS, addDays, addPick, clean, gameOn, londonDay, picksFor, scoreOf, shareText, timesMore, verdictFor, winner } from "../apps/public/lib/play.js";
import { AHEAD, CLOSE, MAX_DAYS, MIN_UK_SALES, REST, WIDE, pickDay, planGames, playable } from "../apps/public/lib/play-pick.js";

const now = Date.parse("2026-12-29T07:00:00Z"), today = "2026-12-29", ago = (d) => new Date(now - d * 86400000).toISOString();
const item = (id, pence, over = {}) => ({ id, q: `Card ${id}`, name: `Card ${id}`, number: String(id), set_name: "A Set", pence, image: `https://pics.test/${id}.webp`, ...over });
const look = (pence, over = {}) => ({ pence, used: 20, uk_pence: pence, uk_used: 12, kept: 20, looked_at: ago(1), ...over });
const can = (x, l) => playable([x], new Map([[x.id, l]]), now).length === 1;

// What may be an answer.
assert.ok(can(item(1, 1000), look(1100)));
for (const [why, x, l] of [
  ["not a UK price", item(1, 1000), look(1100, { uk_pence: 900 })], ["too few UK sales", item(1, 1000), look(1100, { uk_used: MIN_UK_SALES - 1 })],
  ["never looked up", item(1, 1000), undefined], ["no price", item(1, 1000), look(null)], ["matched on the name alone", item(1, 1000), look(1100, { kept: 0 })],
  ["looked up too long ago", item(1, 1000), look(1100, { looked_at: ago(MAX_DAYS + 1) })], ["miles off Cardmarket", item(1, 1000), look(3100)],
  ["miles under it", item(1, 4000), look(1100)], ["pennies", item(1, 300), look(300)], ["no picture", item(1, 1000, { image: null }), look(1100)], ["no page", item(1, 1000, { q: null }), look(1100)]
]) assert.ok(!can(x, l), `${why} could be an answer`);
assert.equal(playable([item(1, 1000), item(2, 1000, { q: "Card 1" })], new Map([[1, look(1000)], [2, look(1000)]]), now).length, 1, "one card listed twice");

// The pairs, over a year of days.
const items = Array.from({ length: 400 }, (_, i) => item(i + 1, Math.round(500 * 1.0125 ** i))), looks = new Map(items.map((x) => [x.id, look(x.pence)])), cards = playable(items, looks, now);
assert.equal(cards.length, 400);
let left = 0;
for (let i = 0; i < 365; i++) {
  const day = addDays(today, i), g = pickDay(day, cards), ids = g.rounds.flat().map((c) => c.id), gaps = g.rounds.map(([a, b]) => Math.max(a.pence, b.pence) / Math.min(a.pence, b.pence));
  assert.equal(g.rounds.length, ROUNDS); assert.equal(new Set(ids).size, ROUNDS * 2, "a card came up twice");
  assert.ok(gaps.every((x) => x >= CLOSE && x <= WIDE), `${day}: ${gaps}`); assert.deepEqual(gaps, [...gaps].sort((a, b) => b - a), "it gets harder");
  left += g.rounds.filter((r) => winner(r) === 0).length;
  assert.ok(gameOn({ days: [g] }, day), "the page would refuse a game the job made");
}
assert.ok(left > 365 * 5 * 0.44 && left < 365 * 5 * 0.56, `the left one wins ${left} of ${365 * 5}`);
assert.deepEqual(pickDay(today, cards), pickDay(today, [...cards].reverse()), "the same day is the same game, whatever order the cards arrive in");
assert.notDeepEqual(pickDay(today, cards).rounds, pickDay(addDays(today, 1), cards).rounds);
assert.equal(pickDay(today, cards.slice(0, 9)), null, "nine cards isn't five pairs");
assert.equal(pickDay(today, cards.map((c) => ({ ...c, pence: 1000 }))), null, "no fair pairs, no game");

// Today's game is fixed once written. Later ones take the newer prices.
{
  const first = planGames(null, cards, now), moved = cards.map((c) => ({ ...c, pence: Math.round(c.pence * 1.1) })), again = planGames(first, moved, now + 6 * 3600000);
  assert.deepEqual(first.days.map((d) => d.day), Array.from({ length: AHEAD + 1 }, (_, i) => addDays(today, i)));
  assert.deepEqual(again.days[0], first.days[0], "today's game changed under somebody");
  assert.notDeepEqual(again.days[1], first.days[1]);
  const next = planGames(again, cards, now + 86400000);
  assert.deepEqual(gameOn(next, addDays(today, 1)), gameOn(again, addDays(today, 1)), "tomorrow's is fixed once it is today's");
  assert.deepEqual(planGames(first, [], now), first, "a morning with no prices keeps the games already written");
  assert.deepEqual(planGames(null, [], now), { days: [] });
  // Two weeks of mornings: rested, and not kept for ever.
  let row = null;
  for (let i = 0; i < 30; i++) row = planGames(row, cards, now + i * 86400000);
  assert.equal(row.days.length, REST + 1 + AHEAD);
  const seen = row.days.flatMap((d) => d.rounds.flat().map((c) => c.id));
  assert.equal(new Set(seen).size, seen.length, "a card came back inside a fortnight");
}

// Never half a game.
const g = pickDay(today, cards);
for (const bad of [null, {}, { days: [] }, { days: "x" }, { days: [{ ...g, rounds: g.rounds.slice(1) }] }, { days: [{ ...g, rounds: g.rounds.map(([a, b]) => [a, { ...b, pence: null }]) }] }, { days: [{ ...g, rounds: g.rounds.map(([a, b]) => [a, { ...b, image: null }]) }] }]) assert.equal(gameOn(bad, today), null);
assert.equal(gameOn({ days: [g] }, addDays(today, 1)), null, "yesterday's is not today's");

// The day is London's.
assert.equal(londonDay(Date.parse("2026-06-30T23:30:00Z")), "2026-07-01"); assert.equal(londonDay(Date.parse("2026-12-30T23:30:00Z")), "2026-12-30");

// Score and the run of days.
const play = (s, day, picks) => picks.reduce((x, p) => addPick(x, day, p), s), all = g.rounds.map(winner), d2 = addDays(today, 1), d3 = addDays(today, 2), d5 = addDays(today, 4);
assert.equal(scoreOf(g, all), 5); assert.equal(scoreOf(g, all.map((x) => 1 - x)), 0); assert.equal(scoreOf(g, all.slice(0, 2)), 2);
let s = play(clean(null), today, [0, 1, 0, 1]);
assert.equal(s.streak, 0, "an unfinished game isn't a day"); s = addPick(s, today, 0);
assert.deepEqual([s.streak, s.best, s.last], [1, 1, today]);
assert.equal(addPick(s, today, 1), s, "a sixth pick"); s = play(play(s, d2, all), d3, all); assert.equal(s.streak, 3);
assert.equal(play(s, today, all), s, "an old tab can't change a newer day"); s = play(s, d5, all);
assert.deepEqual([s.streak, s.best], [1, 3], "a missed day starts it again and the best stays");
for (const junk of [undefined, "x", [], { day: "x", picks: [0], streak: -4, best: "lots" }]) assert.deepEqual(clean(junk), { day: null, picks: [], last: null, streak: 0, best: 0 });
assert.deepEqual(clean({ day: today, picks: [0, 1, 7, 1] }).picks, [0, 1]); assert.deepEqual(clean(JSON.parse(JSON.stringify(s))), s); assert.deepEqual(picksFor(s, today), []);
assert.equal(shareText(today, 4, 1), "Last Comp Higher or Lower, 29 Dec: 4/5"); assert.equal(shareText(today, 5, 3), "Last Comp Higher or Lower, 29 Dec: 5/5, 3 days in a row");
assert.equal(timesMore([{ pence: 1000 }, { pence: 2000 }]), "2"); assert.ok([0, 1, 2, 3, 4, 5].every(verdictFor));

// It spends nothing, sends nothing, sells nothing, and has nothing made up in it.
const read = (f) => readFileSync(new URL(`../apps/public/${f}`, import.meta.url), "utf8"), files = ["app/play/page.js", "app/play/Game.js", "app/play/cached.js", "lib/play.js", "lib/play-pick.js", "lib/play-store.js"];
for (const f of files) {
  const src = read(f);
  assert.ok(!/api\/|soldcomps|sendBeacon|XMLHttpRequest|\bfetch\(/i.test(src), `${f} could spend a lookup or send a score`);
  assert.ok(!/epn|ebay\.co|AdNote/i.test(src), `${f}: no eBay links on the game`);
  assert.ok(!/dearest|\u2014|\p{Extended_Pictographic}/iu.test(src), `${f}: wording`);
}
assert.ok(!/play-pick/.test(files.slice(0, 3).map(read).join()), "a visit must never pick a game");
assert.match(read("app/play/page.js"), /alternates: \{ canonical: "\/play" \} \} : \{ robots/, "a canonical or a noindex, never both");
assert.match(read("app/privacy/page.js"), /Higher or Lower/); assert.match(read("app/sitemap.js"), /todaysGame/); assert.match(read("app/page.js"), /href="\/play"/);
assert.match(readFileSync(new URL("build-set-boards.mjs", import.meta.url), "utf8"), /planGames\(saved, cards\)/);
console.log("Higher or Lower: fair pairs off prices we'd stand behind, a started game never changes, and nothing leaves the device.");
