/** The game's eras, how sealed product has moved in each, and the smooth chart line (Last Comp). */
import assert from "node:assert/strict";
import { byEra, eraOf, ERAS, eraSpan } from "../apps/public/lib/eras.js";
import { cautious, groupMove, MIN_PRODUCTS, sealedEras } from "../apps/public/lib/market/sealed-eras.js";
import { headlineBox, raritiesOf } from "../apps/public/lib/set-cards.js";
import { areaPath, smoothPath } from "../apps/public/lib/smooth.js";

for (const [name, released, want] of [
  ["Skyridge", "2003-05-12", "wizards"], ["Ruby & Sapphire", "2003-06-18", "ex"], ["Legendary Treasures", "2013-11-06", "black-white"], ["XY", "2014-02-05", "xy"],
  ["Lost Origin", "2022-09-09", "sword-shield"], ["Paldean Fates", "2024-01-26", "scarlet-violet"], ["Mega Evolution", "2025-09-26", "mega-evolution"],
  // Promos come out before their era's first set, and kits have no date.
  ["XY Black Star Promos", "2013-10-12", "xy"], ["SWSH Black Star Promos", "2019-11-15", "sword-shield"], ["SM Trainer Kit", null, "sun-moon"], ["EX Deoxys", "2005-02-14", "ex"]
]) assert.equal(eraOf({ name, released })?.key, want, name);
assert.equal(eraOf({ name: "Prize Pack Series One", released: "2019-11-15" }), null, "a date that isn't its own says nothing");
assert.equal(eraOf({ name: "Some Set" }), null, "never guessed");
assert.equal(eraOf({ released: "2020-01-10", lang: "ja" }).key, "sword-shield", "Japan's eras start first");
assert.ok(ERAS.every((e, i) => !i || (e.en < ERAS[i - 1].en && e.ja < ERAS[i - 1].ja)), "newest first");
assert.deepEqual(eraSpan("sun-moon"), { from: "2017-02-03", to: "2020-02-07" });
assert.deepEqual(byEra([{ name: "A" }, { name: "Lost Origin", released: "2022-09-09" }]).map((g) => g.key), ["sword-shield", null], "what we can't place goes last");

assert.equal(cautious(0.4, 0.1), 0.1, "the smaller move of the two");
assert.equal(cautious(0.4, -0.1), 0, "pointing opposite ways is no move");
const D = ["2026-10-01", "2026-11-01", "2026-12-01", "2026-12-31"];
const box = (trend, low, base = 100) => ({ era: "sun-moon", days: new Map(D.map((d, i) => [d, { trend: base * (1 + (trend * i) / 3), low: base * 0.9 * (1 + (low * i) / 3) }])) });
const many = (n, ...a) => Array.from({ length: n }, () => box(...a)), run = (list) => sealedEras(list, { dates: D, asOf: D[3], month: D[2], quarter: D[0] }).find((e) => e.key === "sun-moon");
const up = run(many(MIN_PRODUCTS, 0.6, 0.12));
assert.equal(up.quarter, 0.12, "a trend running away from the cheapest box is held to it");
assert.equal(up.points.at(-1).value, 112, "and the line ends on the figure beside it");
assert.equal(run(many(MIN_PRODUCTS - 1, 0.6, 0.12)).quarter, null, "too few products, no figure");
assert.equal(run(many(40, 0, 0.3)).quarter, null, "nobody bought one, so nothing is said");
assert.equal(run(many(40, 0.3, 0.3, 5)).quarter, null, "cheap things on the first day aren't counted");
assert.equal(groupMove(many(40, 0.3, 0.3).map((p) => p.days), D[0], "2020-01-01"), null, "a day we don't hold");

const s = (name, sealedType, pence = 10000) => ({ name, sealedType, pence });
assert.equal(headlineBox([s("Lost Origin Booster Box (18 Boosters)", "booster-box"), s("Lost Origin Booster Box", "booster-box")]).name, "Lost Origin Booster Box", "the full box, not the half one");
assert.equal(headlineBox([s("151 Pokémon Center Elite Trainer Box", "elite-trainer-box"), s("151 Elite Trainer Box", "elite-trainer-box")]).label, "Elite Trainer Box");
assert.equal(headlineBox([s("151 Booster", "booster")]), null);
assert.deepEqual(raritiesOf([{ rarity: "Rare" }, { rarity: "Common" }, { rarity: "Common" }, {}]), [["Common", 2], ["Rare", 1]]);

// A curve that bulged past its points would draw a price nobody paid.
const pts = [[0, 50], [10, 50], [20, 10], [30, 80], [31, 80], [60, 79], [90, 5]], nums = smoothPath(pts).slice(1).split("C").map((c) => c.trim().split(/\s+/).map(Number));
assert.deepEqual([nums[0], ...nums.slice(1).map((c) => c.slice(4))], pts, "it goes through every point");
nums.slice(1).forEach((c, i) => { const lo = Math.min(pts[i][1], pts[i + 1][1]) - 0.1, hi = Math.max(pts[i][1], pts[i + 1][1]) + 0.1; assert.ok(c[1] >= lo && c[1] <= hi && c[3] >= lo && c[3] <= hi, `part ${i} stays between its ends`); });
assert.equal(smoothPath([]), "");
assert.ok(areaPath(pts, 100).endsWith("L90.0 100L0.0 100Z"));
console.log("✓ eras, sealed moves and the smooth line");
