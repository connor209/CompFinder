/** Wishlist cards that reach your price: only a UK price counts, and it is said once. */
import assert from "node:assert/strict";
import { hitsOf, isHit, keepTold, marks, unseen } from "../apps/public/lib/hits.js";
import { assessConfidence } from "../apps/public/lib/confidence.js";

const w = (id, targetPence) => ({ id, targetPence }), at = (id, soldPence, guidePence) => [id, { soldPence, guidePence }];
assert.ok(isHit(w(1, 500), { soldPence: 500 })); assert.ok(!isHit(w(1, 499), { soldPence: 500 }));
assert.ok(!isHit(w(1, 500), { soldPence: null, guidePence: 100 }), "a European average isn't your price reached");
assert.ok(!isHit(w(1, null), { soldPence: 1 })); assert.ok(!isHit(w(1, 500), undefined));
const list = [w(1, 500), w(2, 500), w(3, 500)], live = new Map([at(1, 400), at(2, 900), at(3, null, 100)]);
const hits = hitsOf(list, live);
assert.deepEqual(hits.map((h) => h.id), [1]);
const told = marks(hits);
assert.equal(unseen(hits, told).length, 0, "once told, not again");
assert.equal(unseen([w(1, 450)], told).length, 1, "a new price of yours is a new question");
assert.deepEqual(keepTold(told, list, live), told);
assert.deepEqual(keepTold(told, list, new Map([at(1, 600)])), [], "gone back up, so coming down again is news");
assert.deepEqual(keepTold(told, list, new Map()), told, "a price that didn't load changes nothing");
assert.deepEqual(keepTold(told, [], live), []);

// "High" and "a ballpark" can't both be said.
const sure = (...p) => assessConfidence({ rec: { confidence: "High", rawPence: p[0], included: p.map((totalPence) => ({ totalPence })) } });
assert.equal(sure(1000, 1100, 1200).tier, "High"); assert.match(sure(1000, 1100, 1200).prose, /agree closely/);
assert.equal(sure(1000, 1100, 3000).tier, "Medium"); assert.match(sure(1000, 1100, 3000).prose, /ballpark/);
console.log("wishlist hits: a UK price at or under yours, said once, and said again only when it's new.");
