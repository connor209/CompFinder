/**
 * Every card in a set, one line a card, and the "i" buttons the site's
 * explanations sit behind (Last Comp).
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { byNumber, cardsOfSet, figureOf } from "../apps/public/lib/set-cards.js";

const row = (cardmarket_id, name, collector_number, rarity = "Common", expansion = "Base Set") => ({ cardmarket_id, name, collector_number, rarity, expansion, expansion_code: "BS", game: "pokemon" });
const got = cardsOfSet([row(9, "Pikachu", "58", "Promo"), row(12, "Pikachu", "58"), row(3, "Charizard", "4", "Rare Holo"), row(5, "Online Code Card", null, "Code Card"), row(6, "Charizard", "4", "Oversized"), row(7, "Mew", "TG01", "Rare"), row(8, "Abra", "43")]);
assert.deepEqual(got.map((c) => [c.name, c.id]), [["Charizard", 3], ["Abra", 8], ["Pikachu", 12], ["Mew", 7]], "one line a card, the ordinary copy's, in number order, and no code cards");
assert.deepEqual(got[2].ids, [12, 9], "the stamped one is remembered, for its picture");
assert.deepEqual([{ number: "", name: "Z" }, { number: "10", name: "b" }, { number: "9", name: "a" }].sort(byNumber).map((c) => c.number), ["9", "10", ""]);
const v = (x) => ({ versions: [{ printing: "plain", ...x }] });
assert.equal(figureOf({ ...v({ pence: 300, used: 4 }), guide: 900 }).kind, "sold", "a UK sold price comes first");
assert.equal(figureOf({ ...v({ low: 99, high: 149 }), guide: 900 }).kind, "range");
assert.deepEqual(figureOf({ ...v({}), guide: 900 }), { kind: "guide", pence: 900 }, "an average is never called sold");
assert.deepEqual(figureOf({ ...v({}), guide: 4 }), { kind: "under", pence: 4 }, "4p on the continent is only ever said as under a pound");
assert.equal(figureOf({ ...v({ low: 99, high: 149 }), guide: 4 }).kind, "range", "and a UK guide beats it");
assert.equal(figureOf(v({})).kind, "none");

const root = new URL("../apps/public/app/", import.meta.url), files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => [f, readFileSync(new URL(f, root), "utf8")]);
const info = files.find(([f]) => f === "Info.js")[1];
for (const need of ["aria-expanded", "aria-label", "Escape"]) assert.ok(info.includes(need), `the i button has lost ${need}`);
for (const [f, src] of files) {
  // It can sit inside a paragraph, and a paragraph inside a paragraph breaks the page on load.
  for (const m of src.matchAll(/<Info\b[^>]*>([\s\S]*?)<\/Info>/g)) assert.ok(!/<(?:p|div|ul|ol|h\d|section)\b/.test(m[1]), `${f}: only spans inside an Info`);
}
// The ad line and what kind of price it is are never only behind a button.
assert.ok(!/<(?:Info|H2)\b[^>]*(?:commission)/.test(files.map(([, s]) => s).join("\n")) && /<b>Ad:<\/b>/.test(files.find(([f]) => f === "Brand.js")[1]), "the ad line stays in sight");
console.log("✓ set cards and info buttons");
