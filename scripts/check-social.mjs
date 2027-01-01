/**
 * The daily posts (tools/social): that nothing unfilled can go out, that a
 * price is always pounds and pence, that the strip marks the right bar, and
 * that the words keep the house style. No browser: render.mjs does the fitting.
 */
import assert from "node:assert/strict";
import { CLEAN_VIDEO, GUESS_PLAN, GUESS_VIDEO, MAX_SECONDS, MIN_SECONDS, PLAN, faults, makeVideo, seconds } from "../tools/social/video.mjs";
import { PLACEHOLDER, compOfTheDay, daySet, day, gbp, guessEnd, guessFrame, higherLower, higherLowerAnswer, move, strip, unfilled, videoCard } from "../tools/social/templates.mjs";

const pic = "data:image/png;base64,AAAA";
const card = (o = {}) => ({ name: "Umbreon VMAX", set: "Evolving Skies", number: "215/203", image: pic, medianPence: 102519, loPence: 90000, hiPence: 114065, sales: 9, lastPence: 100000, lastDate: "2026-12-06",
  linePence: 102000, lineSales: 8, right: 1, options: [68319, 102519, 153719], wasPence: 100, nowPence: 120, pct: 0.2, strip: [{ pence: 90000, on: "2026-12-02" }, { pence: 900000, junk: true }, { pence: 100000, on: "2026-12-06" }], ...o });
const full = () => ({ comp: card(), top: { set: "Evolving Skies", cards: [1, 2, 3, 4, 5].map(() => card()), asOf: "2026-12-07" }, moves: { up: [card()], down: [card({ pct: -0.2 })], asOf: "2026-12-07" }, grades: card({ nine: { pence: 110000, sales: 6 }, ten: { pence: 300000, sales: 7 }, asOf: "2026-12-07" }), budget: { budgetPence: 2000, totalPence: 1990, cards: [1, 2, 3, 4].map(() => card()), asOf: "2026-12-07" }, pair: { cards: [card(), card()], asOf: "2026-12-07" }, guess: card(), quiz: card(), answer: card() });

for (const [name, html] of daySet(PLACEHOLDER)) if (!name.startsWith("4-video-7") && !name.startsWith("4-video-9")) assert.ok(unfilled(html).length, `${name} with nothing filled in must be held`);
assert.ok(unfilled(daySet(PLACEHOLDER).find(([n]) => n === "4-video-7-outro")[1]).length);
for (const [name, html] of daySet(full())) assert.deepEqual(unfilled(html), [], `${name} is complete and may go`);

// Any one figure missing holds the post it is on.
for (const k of ["name", "set", "number", "image", "medianPence", "loPence", "sales", "lastPence", "lastDate"]) assert.ok(unfilled(compOfTheDay(card({ [k]: undefined }))).length, `no ${k}: held`);
for (const p of [0, null, undefined, NaN, -5]) assert.equal(gbp(p), "£00.00");
assert.equal(gbp(2450), "£24.50"); assert.equal(gbp(100350), "£1,003.50"); assert.equal(gbp(1), "£0.01");
assert.equal(move(0.12), "▲ +12%"); assert.equal(move(-0.08), "▼ -8%");
assert.ok(unfilled(move(0.001)).length, "a move that rounds to nothing isn't a mover");
assert.equal(day("2026-12-06"), "6 Dec"); assert.equal(day(""), "[date]");

// The black bar is the last COUNTED sale, even when junk sold after it.
const s = strip([{ pence: 100 }, { pence: 110 }, { pence: 900, junk: true }], 200);
assert.equal((s.match(/class="last"/g) || []).length, 1);
assert.equal((s.match(/<i /g) || []).length, 2, "a sale we left out is never drawn");
assert.ok(s.includes("£1.10"));

// Previous sales: the three counted ones before the last, each with its day.
{
  const run = [500, 100, 200, 300, 777].map((p, i) => ({ pence: p * 100, on: `2026-12-0${i + 1}` })); run.splice(3, 0, { pence: 88800, on: "2026-12-04", junk: true });
  const list = (html) => [...html.matchAll(/<p><span class="muted">([^<]+)<\/span><b>([^<]+)<\/b><\/p>/g)].map((m) => `${m[1]} ${m[2]}`);
  for (const draw of [compOfTheDay, higherLower]) {
    assert.deepEqual(list(draw(card({ strip: run }))), ["2 Dec £100.00", "3 Dec £200.00", "4 Dec £300.00"]);
    assert.ok(unfilled(draw(card({ strip: run.map(({ on, ...s }) => s) }))).length, "a sale with no day: held");
  }
  assert.ok(!higherLower(card({ strip: run })).includes("777.00"), "the question never shows the sale it is asking about");
}

assert.ok(higherLowerAnswer(card({ lastPence: 110000 })).includes("Higher."));
assert.ok(higherLowerAnswer(card({ lastPence: 90000 })).includes("Lower."));
assert.ok(unfilled(higherLowerAnswer(card({ lastPence: 102000 }))).length, "sold for exactly the line: neither, so held");
assert.ok(!daySet(full()).some(([, h]) => /circle back|dearest|—|undefined/.test(h.replace(/<style>.*?<\/style>/gs, ""))));
assert.ok(unfilled("<p>a — b</p>").length);
for (const none of [undefined, [], [{ pence: 900, junk: true }]]) assert.ok(unfilled(compOfTheDay(card({ strip: none }))).length, "no counted sales: held, never drawn with example bars");

// Instagram's feed crops a Reel to 4:5, so nothing starts above 285; the caption takes the bottom and the buttons the right.
{ const [, t, r, b] = videoCard(card(), 1).match(/\.reel\{padding:(\d+)px (\d+)px (\d+)px/).map(Number); assert.ok(t >= 285 && r >= 140 && b >= 400); }

// The video: 20 to 30 seconds, 5 down to 1, each price held back then shown.
{
  const frames = PLAN.map(([f]) => f), drawn = daySet(full()).map(([f]) => f);
  assert.deepEqual(frames.filter((f) => !drawn.includes(f)), [], "every frame it needs is one that is drawn");
  assert.deepEqual(drawn.filter((f) => f.startsWith("4-") && !frames.includes(f) && !f.endsWith("-clean")), []);
  assert.ok(seconds() >= MIN_SECONDS && seconds() <= MAX_SECONDS);
  assert.deepEqual(frames.filter((f) => /number-\d$/.test(f)).map((f) => f.slice(-1)), ["5", "4", "3", "2", "1"]);
  for (const f of frames.filter((x) => /number-\d$/.test(x))) assert.equal(frames[frames.indexOf(f) - 1], `${f}-hidden`);
  assert.ok(videoCard(card(), 1, { hidden: true }).match(/visibility:hidden/g).length === 2 && !videoCard(card(), 1).includes("visibility:hidden"), "the price and its sales wait, nothing else");
  const ok = { streams: [{ codec_type: "video", codec_name: "h264", pix_fmt: "yuv420p", width: 1080, height: 1920 }, { codec_type: "audio" }], format: { duration: String(seconds()) } };
  assert.deepEqual(faults(ok), []);
  assert.ok(faults({ ...ok, format: { duration: "12" } }).length && faults({ ...ok, streams: ok.streams.slice(0, 1) }).length && faults(null).length, "a short, silent or unreadable file is held");
  assert.match(makeVideo("/nowhere-at-all").why, /no frame for/);
}
// Guess the price: the card from the first frame, and nothing about the answer until its own.
{
  const frames = GUESS_PLAN.map(([f]) => f), drawn = daySet(full()).filter(([f]) => f.startsWith("6-")), body = (h) => h.replace(/<style>.*?<\/style>/gs, "");
  assert.deepEqual(drawn.map(([f]) => f), frames, "every frame drawn is used, in order");
  assert.ok(seconds(GUESS_PLAN) >= GUESS_VIDEO.min && seconds(GUESS_PLAN) <= GUESS_VIDEO.max);
  const [ask, three, two, one, answer, end] = drawn.map(([, h]) => body(h));
  assert.ok(ask.includes(pic) && ask.includes("Guess the") && GUESS_VIDEO.keep[0] === frames[0], "the first frame has the card on it, and is the cover");
  const other = (right) => body(guessFrame(card({ right }), "one"));
  assert.equal(other(0), other(2), "before the answer, every frame is the same whichever is right");
  for (const h of [ask, three, two, one]) assert.ok(!/median|sales|opacity/i.test(h));
  assert.ok(!/£\d/.test(ask), "no price to read before the question has been");
  for (const h of [three, two, one]) for (const p of ["£683.19", "£1,025.19", "£1,537.19"]) assert.ok(h.includes(p));
  assert.ok(answer.includes('<span class="box">B.</span>') && (answer.match(/opacity/g) || []).length === 2 && end.includes("£1,025.19"));
  for (const k of ["options", "name", "image", "medianPence", "loPence", "sales", "strip"]) assert.ok([...["three", "answer"].map((s) => guessFrame(card({ [k]: undefined }), s)), guessEnd(card({ [k]: undefined }))].some((h) => unfilled(h).length), `no ${k}: held`);
  assert.ok(unfilled(guessFrame(card({ right: undefined }), "answer")).length);
  assert.match(makeVideo("/nowhere-at-all", GUESS_VIDEO).why, /6-guess-1-ask/);
}
{ // TikTok's copy: not our name, logo or address anywhere in it.
  const set = new Map(daySet(full()).map(([n, h]) => [n, h])); assert.equal(CLEAN_VIDEO.plan.length, PLAN.length); assert.ok(CLEAN_VIDEO.name > "4-top5-video.mp4", "second file on the post");
  for (const [f] of CLEAN_VIDEO.plan) assert.ok(set.has(f) && !/last ?comp|<img src="data:image\/svg/i.test(set.get(f).replace(/<style>.*?<\/style>/gs, "")), `${f} has our name on it`); }
{ // The explainers: no price in any, nothing unfilled, and the house style.
  const { EXPLAINERS, explainerSet } = await import("../tools/social/explainers.mjs"); assert.equal(EXPLAINERS.length, 7);
  for (const [n, h] of explainerSet()) assert.deepEqual(unfilled(h), [], n);
  for (const e of EXPLAINERS) assert.ok(!/£|[–—]|\p{Extended_Pictographic}|dearest|circle back/iu.test(JSON.stringify(e)), `${e.id} breaks a house rule`); }
console.log("social: ok");