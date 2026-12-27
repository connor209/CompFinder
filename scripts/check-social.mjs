/**
 * The daily posts (tools/social): that nothing unfilled can go out, that a
 * price is always pounds and pence, that the strip marks the right bar, and
 * that the words keep the house style. No browser: render.mjs does the fitting.
 */
import assert from "node:assert/strict";
import { PLACEHOLDER, compOfTheDay, daySet, day, gbp, higherLowerAnswer, move, strip, unfilled } from "../tools/social/templates.mjs";

const pic = "data:image/png;base64,AAAA";
const card = (o = {}) => ({ name: "Umbreon VMAX", set: "Evolving Skies", number: "215/203", image: pic, medianPence: 102519, loPence: 90000, hiPence: 114065, sales: 9, lastPence: 100000, lastDate: "2026-12-06",
  linePence: 102000, lineSales: 8, wasPence: 100, nowPence: 120, pct: 0.2, strip: [{ pence: 90000 }, { pence: 900000, junk: true }, { pence: 100000 }], ...o });
const full = () => ({ comp: card(), top: { set: "Evolving Skies", cards: [1, 2, 3, 4, 5].map(() => card()), asOf: "2026-12-07" }, moves: { up: [card()], down: [card({ pct: -0.2 })], asOf: "2026-12-07" }, quiz: card() });

for (const [name, html] of daySet(PLACEHOLDER)) if (name !== "4-video-7-outro") assert.ok(unfilled(html).length, `${name} with nothing filled in must be held`);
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
assert.ok(s.indexOf('class="last"') < s.indexOf('class="junk"'));
assert.ok(s.includes('class="junk" style="height:100.0%"'), "a slab is drawn to the top, not off it");

assert.ok(higherLowerAnswer(card({ lastPence: 110000 })).includes("Higher."));
assert.ok(higherLowerAnswer(card({ lastPence: 90000 })).includes("Lower."));
assert.ok(unfilled(higherLowerAnswer(card({ lastPence: 102000 }))).length, "sold for exactly the line: neither, so held");
assert.ok(!daySet(full()).some(([, h]) => /circle back|dearest|—|undefined/.test(h.replace(/<style>.*?<\/style>/gs, ""))));
assert.ok(unfilled("<p>a — b</p>").length);
assert.ok(compOfTheDay(card()).includes("Crossed through"));
assert.ok(!compOfTheDay(card({ strip: [{ pence: 100 }] })).includes("Crossed through"), "no junk drawn, none mentioned");
console.log("social: ok");
