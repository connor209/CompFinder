/**
 * What CardCropper asks the app for (apps/app/lib/cardcropper-api.js,
 * /api/batch-comps' reprice form, /api/price-rules, /api/price-feedback).
 *
 *   node scripts/check-cardcropper-api.mjs      (or: npm run check)
 *
 * CardCropper is where batches are priced now; the app is its engine. What
 * this pins is that the engine answers it with the lab's OWN definitions:
 *
 * - A reprice over picked sales is exactly evidencePrice() — p40, the lowest
 *   under four, the ladder, the floor by game, the condition step.
 * - A rule or a vote from CardCropper builds a feedback row the store accepts,
 *   under surface "cardcropper", keyed on the card's rule key, carrying the
 *   sales counted and left out.
 * - Every fields-form answer carries `rule_key` (and the rule it was priced
 *   with) from ruleKeyFor() — so CardCropper never re-derives the key.
 * - Greps: the reprice form needs no SoldComps key, and the two routes go
 *   through the stores rather than naming a table.
 */
import { readFileSync } from "node:fs";
import { repriceItems, cropperLabRow, cropperRuleArgs, cropperVoteArgs, REPRICE_MAX } from "../apps/app/lib/cardcropper-api.js";
import { evidencePrice } from "../apps/app/lib/lab-evidence.js";
import { feedbackRecord } from "../apps/app/lib/price-feedback.js";
import { priceFieldCards } from "../apps/app/lib/batch-price-core.js";
import { ruleKeyFor } from "../apps/app/lib/price-rules.js";

let failed = 0;
const ok = (name, cond, extra = "") => {
  if (!cond) { failed++; console.log(`FAIL  ${name}${extra ? " — " + extra : ""}`); }
};
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

// --- reprice is evidencePrice, item by item --------------------------------
const sales = [[3.2, 0.9], [4.1, 1.2], [2.5, 0], [6.0, 5.5], [3.9, 0.85]].map(([price, postage]) => ({ price, postage }));
for (const [condition, game] of [["NM", "pokemon"], ["MP", "pokemon"], ["HP", "yugioh"], ["NM", "mtg"], ["LP", ""]]) {
  const [r] = repriceItems([{ id: "KA1", sales, condition, game }]);
  const want = evidencePrice(sales.map((s, i) => ({ id: String(i), ...s, counted: true })), null, { condition, game });
  eq(`reprice ${condition} ${game || "no game"} matches evidencePrice`, r.suggested_pence, want.suggestedPence);
  eq(`reprice ${condition} ${game || "no game"} method`, r.method, want.method);
  eq(`reprice ${condition} id`, r.id, "KA1");
}
const [none] = repriceItems([{ id: "X", sales: [], condition: "NM", game: "pokemon" }]);
eq("no sales, no price", [none.n, none.suggested_pence, none.suggested_price], [0, null, null]);
const [few] = repriceItems([{ id: "Y", sales: sales.slice(0, 2), condition: "NM", game: "pokemon" }]);
eq("under four sales is the lowest", few.method, "lowest");
const [bad] = repriceItems([{ id: "Z", sales: [{ price: "abc", postage: null }], condition: "NM", game: "pokemon" }]);
ok("a junk sale never throws and still floors", bad.suggested_pence === bad.floor_pence, JSON.stringify(bad));
eq("reprice caps the list", repriceItems(Array.from({ length: REPRICE_MAX + 5 }, (_, i) => ({ id: i, sales }))).length, REPRICE_MAX);

// --- rules and votes reach the feedback store as it expects ---------------
const row = {
  sku: "KA12", title: "Ludicolo 19/107 Deoxys Reverse Holo NM", number: "19/107", set: "Deoxys",
  rule_key: "v1|ludicolo|19/107|deoxys|reverse holofoil|english", price: 4.49,
  comps: {
    price: 3.99, confidence: "Medium", decision: "apply",
    evidence: [
      { title: "Ludicolo 19/107 Reverse Holo", price: 3.5, postage: 0.85, counted: true },
      { title: "Ludicolo 19/107 Prerelease Stamped", price: 9.0, postage: 1, counted: false, reason_code: "stampedCopy" }
    ]
  },
  cost: 120, secret: "should never ride along"
};
const lab = cropperLabRow(row);
eq("lab row: sku on the first copy", lab.copies[0].sku, "KA12");
eq("lab row: prices to pence", [lab.pricePence, lab.comps.pence], [449, 399]);
eq("lab row: total worked when absent", lab.comps.evidence[0].total, 4.35);
const ruleArgs = cropperRuleArgs(row, { kinds: ["stamped"], words: [], note: "" }, "[rule: stamped]", row.rule_key);
eq("rule → a 👎 wrong card from cardcropper", [ruleArgs.verdict, ruleArgs.reason, ruleArgs.surface], ["down", "wrongCard", "cardcropper"]);
const rec = feedbackRecord({ ...ruleArgs, userId: "u1", at: "2026-12-01T10:00:00Z" });
eq("rule vote keyed on the rule key", rec.query, row.rule_key);
eq("rule vote carries counted and left out", [rec.comps_used, rec.comps_excluded], [1, 1]);
eq("rule vote: shown is your price over the app's", [rec.final_pence, rec.override_pence], [399, 449]);
ok("nothing off the row rides into the store", !JSON.stringify(rec).includes("should never ride along"));
const up = feedbackRecord({ ...cropperVoteArgs({ verdict: "up", reason: "tooHigh", row }), userId: "u1" });
eq("a 👍 drops any reason", [up.verdict, up.reason, up.surface], ["up", null, "cardcropper"]);
const down = feedbackRecord({ ...cropperVoteArgs({ verdict: "down", reason: "tooLow", comment: "missed the promo", row }), userId: "u1" });
eq("a 👎 keeps its reason and comment", [down.reason, down.comment], ["tooLow", "missed the promo"]);
let threw = false;
try { feedbackRecord({ ...cropperVoteArgs({ verdict: "down", row }), userId: "u1" }); } catch { threw = true; }
ok("a 👎 with no reason is refused", threw);

// --- every fields-form answer says its rule key ----------------------------
const card = { sku: "KA3", name: "Riolu", number: "BW33", set: "Black and White Promos", variant: "", condition: "NM", language: "English" };
const ruleKey = ruleKeyFor(card);
const rule = { kinds: ["stamped"], words: [], note: "" };
const fakeSale = (title, price) => ({ title, itemPricePence: price, postagePence: 0, soldDate: "2026-11-20", location: "GB", itemId: title + price });
const getComps = async () => ({ comps: [fakeSale("Riolu BW33 Black Star Promo", 1499), fakeSale("Riolu BW33 Promo", 1599)], fetchedAt: "2026-12-01T00:00:00Z", cached: true, pageFull: false });
for (const depth of [1, 3]) {
  const [r] = await priceFieldCards([card], { getComps, fatalNow: () => null, depth, userRules: new Map([[ruleKey, rule]]), concurrency: 1 });
  eq(`depth ${depth}: rule_key is ruleKeyFor(card)`, r.rule_key, ruleKey);
  eq(`depth ${depth}: the rule it was priced with`, r.rule, rule);
}
const [failedCard] = await priceFieldCards([card], { getComps: async () => { throw new Error("timeout"); }, fatalNow: () => null, depth: 1, concurrency: 1 });
eq("a failed lookup still carries its key", [failedCard.rule_key, failedCard.rule, failedCard.decision], [ruleKey, null, "hold"]);

// --- greps -----------------------------------------------------------------
const salePic = readFileSync(new URL("../apps/app/app/api/ebay/sale-picture/route.js", import.meta.url), "utf8");
ok("sale-picture only reads (GetItem pictures, nothing that ends or revises)", /fetchItemPictures/.test(salePic) && !/endListing|revise|relist|hide/i.test(salePic.replace(/\/\*[\s\S]*?\*\//g, "")));
const route = readFileSync(new URL("../apps/app/app/api/batch-comps/route.js", import.meta.url), "utf8");
ok("reprice is answered before the SoldComps key is read", route.indexOf("body.reprice") > -1 && route.indexOf("body.reprice") < route.indexOf("soldcomps_api_key"));
for (const f of ["price-rules", "price-feedback", "ebay/sale-picture"]) {
  const src = readFileSync(new URL(`../apps/app/app/api/${f}/route.js`, import.meta.url), "utf8");
  ok(`/api/${f} names no table`, !/card_price_rules|price_feedback"|\.from\(/.test(src));
  ok(`/api/${f} checks the session`, /auth\.getUser\(\)/.test(src));
}

if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("check-cardcropper-api: all good");
