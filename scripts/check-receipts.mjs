/**
 * /receipts: every result a card's price looked at is counted or left out once,
 * the totals are the card pages' own, and half a read never passes for a total.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MIN_CARDS, receiptRow, receiptsBoard } from "../apps/public/lib/receipts.js";

const card = { id: 1, q: "Umbreon 1", name: "Umbreon" }, out = (...r) => r.map((exclusionReason) => ({ exclusionReason }));
const row = (id, counted, ...why) => receiptRow({ ...card, id }, { rec: { included: Array(counted).fill({}) }, excludedComps: out(...why) }, "2026-12-27");
const a = row(1, 3, "graded", "bundle", "multiCardLot");
assert.deepEqual([a.counted, a.left, a.why], [3, 3, { "Graded slabs (PSA, ACE, CGC)": 1, "Sold as part of a bundle or lot": 2 }]);
assert.equal(row(1, 0), null, "a card nothing came back for isn't one we looked at");
assert.equal(row(1, 0, "graded").counted, 0, "a card with no price still had its results looked at");

const lots = Array.from({ length: MIN_CARDS }, (_, i) => row(i + 1, 2, "graded", "nameMismatch", ...(i ? [] : ["graded", "graded"]))), b = receiptsBoard({ complete: true, receipts: lots });
assert.ok(b.ready); assert.equal(b.looked, b.counted + b.left); assert.equal(b.reasons.reduce((t, r) => t + r.n, 0), b.left);
assert.equal(b.top[0].id, 1); assert.ok(Math.abs(b.reasons.reduce((t, r) => t + r.share, 0) - 1) < 1e-9);
assert.equal(receiptsBoard({ complete: false, receipts: lots }).ready, false, "half a read isn't a total");
for (const x of [null, {}, { complete: true, receipts: lots.slice(1) }]) assert.equal(receiptsBoard(x).ready, false);

// The real pricing: what it counted and what it left out come to every sale it was given.
{
  const { priceCard } = await import("../apps/public/lib/price.js");
  const sale = (i, title, extra = {}) => ({ title, itemPricePence: 5000 + i * 10, postagePence: 0, endedAt: new Date(Date.now() - i * 864e5).toISOString(), url: `u${i}`, itemId: `i${i}`, location: "United Kingdom", ...extra });
  const comps = [1, 2, 3, 4, 5, 6].map((i) => sale(i, "Umbreon VMAX 215/203 Evolving Skies")).concat(sale(7, "PSA 10 Umbreon VMAX 215/203 Evolving Skies"), sale(8, "Espeon VMAX 270/264"), sale(9, "Umbreon VMAX 215/203 proxy"));
  const r = receiptRow(card, priceCard({ name: "Umbreon VMAX", number: "215", set: "Evolving Skies", q: "Umbreon VMAX 215/203 Evolving Skies" }, comps), null);
  assert.equal(r.counted + r.left, comps.length); assert.ok(r.counted >= 6 && r.left >= 2);
}

const page = readFileSync(new URL("../apps/public/app/receipts/page.js", import.meta.url), "utf8");
assert.ok(!/api\/price|soldcomps/i.test(page.replace(/\/\*[\s\S]*?\*\//g, "")), "it spends no lookup");
assert.ok(!/junk|dearest|—/i.test(page), "a slab isn't junk");

// 28 December 2026: 7 seconds only ever reached half the cards, so the page never had its totals.
const app = (p) => readFileSync(new URL(`../apps/public/${p}`, import.meta.url), "utf8"), reader = app("lib/card-page.js");
const budget = Number(reader.match(/budgetMs = (\d+)/)[1]) + Number(reader.match(/gradingMs < (\d+)/)[1]);
assert.ok(budget >= 25000, "time to price every published card");
for (const p of ["receipts/page.js", "grading/page.js", "sets/page.js", "sets/share.png/route.js", "sitemap.js"]) {
  assert.ok(Number(app(`app/${p}`).match(/maxDuration = (\d+)/)?.[1]) * 1000 >= budget + 15000, `${p} outlasts the read it may have to make`);
}
console.log("receipts: ok");
