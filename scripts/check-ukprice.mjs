/**
 * Whose sales a card's price is made of (Last Comp).
 *
 *   node scripts/check-ukprice.mjs      (or: npm run check)
 *
 * UK sellers alone once MIN_UK_SALES of theirs counted, everyone otherwise.
 * What can go wrong quietly: the headline and the sales listed under it coming
 * from different sets, an overseas sale vanishing from the workings instead of
 * being counted as left out, and a UK raw price compared with a worldwide slab.
 */
import { readFileSync } from "node:fs";
import { MIN_UK_SALES, priceCard } from "../apps/public/lib/price.js";
import { derive } from "../apps/public/lib/use-card.js";
import { shareFields } from "../apps/public/lib/share-card.js";

let failed = 0;
const eq = (label, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) { failed++; console.error(`  ${label}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); } };
const ok = (label, v) => eq(label, !!v, true);

const Q = "Umbreon VMAX 215/203 Evolving Skies";
const card = { name: "Umbreon VMAX", number: "215/203", set: "Evolving Skies", language: "English", q: Q };
let n = 0;
const comp = (title, pounds, from = null) => ({ title, itemPricePence: pounds * 100, postagePence: 0, condition: "", itemLocation: from, _source: { url: `https://www.ebay.co.uk/itm/${++n}`, endedAt: new Date(Date.now() - (n % 40) * 864e5).toISOString() } });
const many = (k, ...a) => Array.from({ length: k }, () => comp(...a));
const page = (comps, asked) => derive(card, Q, { comps, hasNextPage: false }, { comps: [] }, 90, asked);
const US = "from United States";

eq("five UK sales is the bar", MIN_UK_SALES, 5);

const a = page([...many(5, Q, 100), ...many(9, Q, 150, US), comp(Q + " Japanese", 90, US)]);
eq("five UK sales make the price", [a.ukLeads, a.marketPence, a.used], [true, 10000, 5]);
eq("the pooled figure is still there, and it is dearer", [a.widePence > 12000, a.wideUsed], [true, 14]);
eq("the range and the list are the same five", [a.lo, a.hi, a.sales.length], [10000, 10000, 5]);
eq("an overseas sale is left out by name, and another reason keeps its own", a.exclusions.map((x) => [x.reason, x.n]), [["Overseas seller", 9], ["Japanese or other non-English print", 1]]);
eq("every sale is counted once or left out once", a.used + a.excludedCount, 15);
eq("and the count, the list and the crosses agree", [a.exclusions.reduce((s, x) => s + x.n, 0), a.leftOut.length], [10, 10]);
ok("nothing says overseas sales are in it", !a.caveats.some((c) => /overseas|wider market/.test(c.text)));

const b = page([...many(4, Q, 100), ...many(9, Q, 150, US)]);
eq("four aren't enough, so everyone counts", [b.ukLeads, b.marketPence === b.widePence && b.marketPence > 12000, b.used, b.ukPence, b.marketUsed], [false, true, 13, 10000, 4]);
ok("and the page says so", b.caveats.some((c) => c.text === "Only 4 of these 13 sales came from UK sellers, so the price counts overseas sellers too."));
eq("a UK sale that doesn't count doesn't help reach five", page([...many(4, Q, 100), comp(Q + " proxy", 100), ...many(9, Q, 150, US)]).ukLeads, false);
const c = page(many(9, Q, 150, US));
eq("no UK sales at all still has a price", [c.ukLeads, c.marketPence, c.ukPence], [false, 15000, null]);
eq("all UK: both figures are one", ((d) => [d.ukLeads, d.marketPence, d.widePence, d.used === d.wideUsed])(page(many(7, Q, 100))), [true, 10000, 10000, true]);
eq("nothing at all has no price", [page([]).marketPence, page([]).ukLeads], [null, false]);
eq("how fast it sells counts every sale, not just UK ones", a.liquidity.label, page([...many(14, Q, 100)]).liquidity.label);

/* -- grading compares the same sellers on both sides ---------------------- */
const slab = `PSA 10 ${Q}`;
const g = page([...many(5, Q, 100), ...many(9, Q, 150, US), ...many(4, slab, 400, US)]);
eq("no UK slabs: overseas on both sides", [g.rawSide.uk, g.rawSide.pence === g.widePence, g.graded[0].medianPence], [false, true, 40000]);
const h = page([...many(5, Q, 100), ...many(9, Q, 150, US), ...many(3, slab, 300), ...many(6, slab, 400, US)]);
eq("three UK slabs: UK on both sides", [h.rawSide.uk, h.rawSide.pence, h.graded[0].medianPence, h.graded[0].count], [true, 10000, 30000, 3]);
eq("asked about as a slab, five UK slabs lead too", ((d) => [d.ukLeads, d.marketPence])(page([...many(5, slab, 300), ...many(6, slab, 400, US)], slab)), [true, 30000]);

/* -- the red, green and blue Mews ------------------------------------------ */
const red = { name: "Mew", number: "R/RGB", set: "30th Celebration", language: "English", q: "Mew R/RGB 30th Celebration" };
const mews = [...many(3, "Pokemon Mew R/RGB 30th Celebration", 2000), ...many(2, "Mew Red RGB Rare 30th Celebration", 2000), ...many(6, "Mew B/RGB 30th Celebration", 3000), ...many(9, "Mew 065/128 30th Celebration", 1), ...many(4, "Mew 30th Celebration RGB", 2500), comp("Mew Red Green Blue RGB set 30th Celebration", 7000)];
eq("a red Mew is priced off red ones alone", ((r) => [r.pence, r.used])(priceCard(red, mews)), [200000, 5]);
eq("no red sales is no price, never another Mew's", ((r) => [r.pence, r.used])(priceCard(red, mews.slice(5))), [null, 0]);
eq("the ordinary one never takes theirs", ((r) => [r.pence, r.used])(priceCard({ ...red, number: "065", q: "Mew 065 30th Celebration" }, mews)), [100, 9]);

/* -- the same figure everywhere ------------------------------------------- */
const p = priceCard(card, [...many(5, Q, 100), ...many(9, Q, 150, US)]);
eq("set pages and share pictures get it too", [p.pence, p.used, p.rec.included.length], [10000, 5, 5]);
eq("the picture says UK", shareFields({ card, marketPence: 10000, used: 5, uk: true }).basis, "5 UK sales · last 90 days");
eq("and only when it is", shareFields({ card, marketPence: 10000, used: 5, uk: "yes" }).basis, "5 sold listings · last 90 days");
const read = (f) => readFileSync(new URL(`../apps/public/${f}`, import.meta.url), "utf8");
ok("both ways of drawing the picture pass it on", /uk: priced\.ukLeads/.test(read("app/card/[q]/share.png/route.js")) && /uk: body\.uk === true/.test(read("app/card/[q]/share.png/route.js")));
ok("the page says whose price it is", /d\.ukLeads && " in the UK"/.test(read("app/card/[q]/CardScreen.js")));

if (failed) { console.error(`check-ukprice: ${failed} failed`); process.exit(1); }
console.log("check-ukprice: ok");
