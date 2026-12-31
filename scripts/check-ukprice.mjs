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
import { FAR_DEARER, knownCut, reprintCut } from "../apps/public/lib/reprints.js";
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

{ // A set whose name starts another's: the total printed on the card tells them apart.
  const bs = { name: "Charizard", number: "4", set: "Base Set", language: "English", q: "Charizard 4 Base Set" }, run = (...cs) => priceCard(bs, cs), ours = many(6, "Charizard 4/102 Base Set Holo", 150);
  const r = run(...ours, ...many(4, "Charizard 4/130 Base Set 2 Holo", 300), comp("Charizard #4 Base Set Holo", 150));
  eq("Base Set 2 isn't Base Set, and a title with no total is kept", [r.pence, r.used, r.excludedComps.map((c) => c.exclusionReason)], [15000, 7, Array(4).fill("setMismatch")]);
  eq("no title prints our total: likelier we're wrong, so nothing goes", run(...many(5, "Charizard 4/130 Base Set", 300)).used, 5);
  const cel = priceCard({ ...bs, set: "Celebrations" }, many(5, "Charizard 4/102 Celebrations", 90));
  eq("the Celebrations sets print the old number, so they're never judged by it", cel.excludedComps.some((c) => c.exclusionReason === "setMismatch"), false);
}

{ // Slabs core reads as raw, all real titles.
  const { missedSlab } = await import("../apps/public/lib/slabs.js");
  const card = { name: "Vaporeon ex" };
  for (const t of ["Pokémon TCG Vaporeon EX Sir 149/131 Prismatic Evolutions Ace Gem Mint 10", "ACE Grading Charizard VMAX Shining Fates SV107/SV122", "Lugia VSTAR Silver Tempest 202/195 English ACE", "Rampardos EX - PG Grading 10 - 045/084", "Dark Blastoise Holo 3/82 English PCG 3"]) eq(`slab: ${t}`, missedSlab(t, card), true);
  for (const t of ["Terapagos ex 169/131 SIR Holo good for ace grading", "Pack fresh 10 Grading contender !! Sylveon ex SIR #156/131", "Prime Catcher ACE SPEC 157/162", "Iono 269/193 Paldea Evolved, Ungraded", "Charizard 4/102 Base Set", "Team Rocket 9/82 grading 10/82"]) eq(`not a slab: ${t}`, missedSlab(t, card), false);
  for (const [t, want] of [["Grand Tree 136/142 ACE Stellar Crown Pokemon NM", false], ["Prime Catcher 157/162 Ace  Holo Card", false], ["Prime Catcher 157/162 ACE GEM MINT 10", true], ["ACE Grading Prime Catcher 157/162", true]]) eq(`an ACE SPEC card: ${t}`, missedSlab(t, { name: "x", aceSpec: true }), want);
  for (const t of ["Sylveon ex 156/131 PSA/ACE ready", "Umbreon ex 161/131 ACE 10 contender"]) eq(`talked up, still raw: ${t}`, missedSlab(t, card), false);
  eq("a card with Ace in its name isn't a slab for it", missedSlab("Ace Trainer 69/98 Ancient Origins", { name: "Ace Trainer" }), false);
  const v = priceCard({ name: "Vaporeon ex", number: "149", set: "Prismatic Evolutions", language: "English", q: "Vaporeon ex 149 Prismatic Evolutions" }, [...many(5, "Vaporeon ex 149/131 Prismatic Evolutions", 140), comp("Vaporeon ex 149/131 Prismatic Evolutions Ace Gem Mint 10", 360)]);
  eq("and it is left out as a slab", [v.used, v.excludedComps.map((c) => c.exclusionReason)], [5, ["graded"]]);
}

{ // Slabs only eBay's own condition gives away, and prices that stand alone.
  const { declaredSlab, strays } = await import("../apps/public/lib/strays.js");
  const u = { name: "Umbreon ex", number: "161", set: "Prismatic Evolutions", language: "English", q: "Umbreon ex 161 Prismatic Evolutions" }, T = "Umbreon ex Prismatic Evolutions SIR EX Holo 161/131 English HP 280";
  const as = (condition, ...cs) => cs.map((c) => ({ ...c, condition })), why = (r) => r.excludedComps.map((c) => c.exclusionReason);
  const r = priceCard(u, [...as("Pre-owned", ...many(8, T, 720)), ...as("New (other)", comp(T, 3078), comp(T, 800))]);
  eq("eBay's Graded condition is a slab, whatever it went for", [r.pence, r.used, why(r)], [72000, 8, ["graded", "graded"]]);
  eq("which conditions, and a title saying ungraded wins", ["New (other)", "Pre-owned", "Brand new", "", undefined].map((condition) => declaredSlab({ title: T, condition })).concat(declaredSlab({ title: "Ungraded " + T, condition: "New (other)" })), [true, false, false, false, false, false]);
  eq("pricing a slab, a graded sale is kept", priceCard({ ...u, asked: "PSA 10 Umbreon ex 161" }, as("New (other)", ...many(5, "Umbreon ex 161/131 Prismatic Evolutions PSA 10", 2000))).used, 5);
  const o = priceCard(u, [...many(8, T, 100), comp(T, 260), comp(T, 39)]);
  eq("a price far off the rest is left out, with the reason", [o.pence, o.used, why(o).sort()], [10000, 8, ["priceOutlier", "priceOutlierLow"]]);
  eq("just inside is kept", priceCard(u, [...many(8, T, 100), comp(T, 195), comp(T, 41)]).used, 10);
  eq("on an old card a cheap copy is a worn one, and stays", [strays([100, 100, 100, 100, 100, 30], "Fossil").low.size, strays([100, 100, 100, 100, 100, 30], "151").low.size], [0, 1]);
  eq("nor is a dear one a stray until it is four times the rest", [strays([100, 100, 100, 100, 100, 350], "Skyridge").high.size, strays([100, 100, 100, 100, 100, 450], "Skyridge").high.size, strays([100, 100, 100, 100, 100, 350], "151").high.size], [0, 1, 1]);
  const five = priceCard(u, [...many(4, T, 100), comp(T, 400), ...many(9, T, 200, "from United States")]);
  eq("taking out a stray doesn't hand the price to overseas sellers", [five.ukLeads, five.pence, five.used], [true, 10000, 4]);
  const birch = { name: "Professor Birch", number: "82", set: "EX Emerald", rarity: "Promo", language: "English", q: "Professor Birch 82 EX Emerald" }, B = "Professor Birch 82/106 EX Emerald";
  const again = priceCard(birch, [9, 10, 23, 23, 23, 69, 96, 451].map((p) => comp(B, p)));
  eq("leaving one stray out never lets back a sale already refused", [again.used, again.hi, why(again).sort()], [6, 6900, ["priceOutlier", "priceOutlier"]]);
  const pz = { name: "Pikachu & Zekrom GX", number: "184", set: "Team Up", language: "English", q: "Pikachu & Zekrom GX 184 Team Up" };
  eq("what core already left out counts towards the quarter", priceCard(pz, [13.5, 24, 32, 35, 129, 350].map((p) => comp("Pikachu & Zekrom GX 184/181 Team Up", p))).hi, 12900);
  eq("on a recent set over twice the middle is a stray, and under it isn't", [450, 450, 399, 419, 419, 433, 390, 391, 461].map((x, i, a) => i ? null : [strays([...a, 995], "Prismatic Evolutions").high.size, strays([...a, 830], "Prismatic Evolutions").high.size, strays([...a, 995], "Skyridge").high.size])[0], [1, 0, 0]);
  eq("a quarter of the sales or more is two cards, not strays", [strays([100, 100, 100, 100, 100, 300, 300], "151").high.size, strays([100, 100, 100, 300], "151").high.size], [0, 0]);
}

const a = page([...many(5, Q, 100), ...many(9, Q, 150, US), comp(Q + " Japanese", 90, US)]);
eq("five UK sales make the price", [a.ukLeads, a.marketPence, a.used], [true, 10000, 5]);
eq("the pooled figure is still there, and it is dearer", [a.widePence > 12000, a.wideUsed], [true, 14]);
eq("the range and the list are the same five", [a.lo, a.hi, a.sales.length], [10000, 10000, 5]);
eq("an overseas sale is left out by name, and another reason keeps its own", a.exclusions.map((x) => [x.reason, x.n]), [["Overseas seller", 9], ["Japanese or other non-English print", 1]]);
{
  const w = page([...many(6, Q, 100), ...many(3, "Umbreon VMAX 95/203 Evolving Skies", 20)]);
  eq("another card's number is left out by name too, not just gone", [w.used, w.excludedCount, w.leftOut.length, w.exclusions.map((x) => [x.reason, x.n])], [6, 3, 3, [["Different card", 3]]]);
}
eq("every sale is counted once or left out once", a.used + a.excludedCount, 15);
eq("and the count, the list and the crosses agree", [a.exclusions.reduce((s, x) => s + x.n, 0), a.leftOut.length], [10, 10]);
ok("nothing says overseas sales are in it", !a.caveats.some((c) => /overseas|wider market/.test(c.text)));

const b = page([...many(4, Q, 100), ...many(9, Q, 150, US)]);
eq("four aren't enough, so everyone counts", [b.ukLeads, b.marketPence === b.widePence && b.marketPence > 12000, b.used, b.ukPence, b.marketUsed], [false, true, 13, 10000, 4]);
ok("and the page says so", b.caveats.some((c) => c.text === "Only 4 of these 13 sales were from the UK, so overseas ones count too."));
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
// eBay marks a slab "New (other)". It leaves the raw price on that, and for a day it left the grades with it.
const told = (xs) => xs.map((c) => ({ ...c, condition: "New (other)" }));
const t = page([...many(5, Q, 100), ...told(many(3, slab, 300)), ...told(many(6, slab, 400, US))]);
eq("a slab eBay calls graded still prices its grade, and not the raw card", [t.marketPence, t.rawSide.uk, t.graded[0]?.label, t.graded[0]?.count, t.graded[0]?.medianPence], [10000, true, "PSA 10", 3, 30000]);
eq("asked about as a slab, five UK slabs lead too", ((d) => [d.ukLeads, d.marketPence])(page([...many(5, slab, 300), ...many(6, slab, 400, US)], slab)), [true, 30000]);

/* -- two prices under one number: the anniversary reprint ------------------ */
// In pounds here, pence in the code.
const cut = (labelled, counted) => { const c = reprintCut(labelled.map((p) => p * 100), counted.map((p) => p * 100)); return c == null ? null : c / 100; };
const dear = [156, 188, 208, 219, 225, 233, 246];
for (const [label, tags, counted, want] of [
  ["Sylveon: labelled copies at £21 to £57 explain the rest down there", [21, 21.5, 30, 30, 48, 57], [19, 23, 29, 55, ...dear], 57],
  ["no labelled reprints, so a gap is only a gap (Lugia ex 105: worn copies)", [], [161, 191, 210, 319, 594, 700, 900, 950], null],
  ["two labelled aren't enough to say (Mew VMAX 269)", [14, 23], [26, 36, ...dear], null],
  ["no gap: the reprint sells for about the same (Arceus VSTAR 123)", [7, 8, 8.5, 9], [5, 6, 6.5, 7, 9, 10], null],
  ["four sales above the gap can't carry the price", [21, 25, 30], [19, 23, 29, 156, 188, 208, 219], null],
  ["one labelled copy at a silly price doesn't move it", [30, 32, 35, 38, 225], [33, ...dear], 38],
  ["labelled copies on both sides show nothing about either", [30, 35, 200, 210], [33, ...dear], null],
  ["a gap under the labelled ones isn't the one", [40, 42, 44], [10, 41, 45, 50, 60, 70, 80], null]
]) eq(label, cut(tags, counted), want);

const syl = { name: "Sylveon ex", number: "156", set: "Prismatic Evolutions", language: "English", q: "Sylveon ex 156 Prismatic Evolutions" };
const plainTitle = "Sylveon ex 156/131 Prismatic Evolutions Special Illustration Rare Holo";
const two = [...[21, 30, 48].map((p) => comp("Sylveon ex 156/131 30th Celebration SIR", p)), ...[20, 23, 25, 29, 55].map((p) => comp(plainTitle, p)), ...dear.map((p) => comp(plainTitle, p)), comp(plainTitle, 25, US), ...many(4, plainTitle, 300, US)];
const s = priceCard(syl, two);
eq("the price is the card's, not the middle of two cards'", [s.used, s.lo, s.hi, s.pence > 15600], [7, 15600, 24600, true]);
eq("the pooled figure leaves the same ones out", s.wide.rec.included.some((x) => x.totalPence < 15600), false);
const why = (r) => s.excludedComps.filter((x) => x.exclusionReason === r).length;
eq("each is left out once, with its reason, and it all adds up", [why("reprint"), why("likelyReprint"), why("nonUkLocation"), s.used + s.excluded], [3, 6, 4, two.length]);
const sp = derive(syl, syl.q, { comps: two, hasNextPage: false }, { comps: [] }, 90);
ok("and the page says so", sp.caveats.some((x) => /anniversary logo/.test(x.text) && /^We left out 5 cheaper sales, £55\.00 or less/.test(x.more)));
const worn = priceCard(syl, two.filter((x) => !/30th/.test(x.title)));
eq("the same sales with nothing labelled all count", worn.used, 12);
// Luxray LV.X, 29 Dec 2026: nearly every UK sale is the Celebrations reprint and only two are the card.
const lux = { name: "Luxray LV.X", number: "109", set: "Rising Rivals", language: "English", q: "Luxray LV.X 109 Rising Rivals" };
const lt = "Luxray GL LV.X 109/111 Rising Rivals Holo", lr = "Luxray GL LV.X 109/111 Celebrations";
const luxSales = [comp(lr, 3), comp(lr, 6), ...[11, 11, 12, 12, 15].map((p) => comp(lr, p, US)), ...[4, 4, 5, 7, 8, 11, 88, 103].map((p) => comp(lt, p)), ...[10, 12, 16, 22, 86, 92, 100, 121, 129, 140, 155, 161].map((p) => comp(lt, p, US))];
const lx = priceCard(lux, luxSales), gone = (r, k) => r.excludedComps.filter((x) => x.exclusionReason === k).length;
eq("Luxray: the originals alone, from everywhere, since two UK sales aren't a price", [lx.ukLeads, lx.used, lx.lo, lx.hi], [false, 10, 8600, 16100]);
eq("and every sale is still accounted for", [gone(lx, "reprint"), gone(lx, "likelyReprint"), lx.used + lx.excluded], [7, 10, luxSales.length]);
eq("a card never reprinted keeps its cheap copies", priceCard({ ...lux, set: "Rising Rivals X" }, luxSales.filter((x) => !/Celebrations/.test(x.title))).excludedComps.some((x) => x.exclusionReason === "likelyReprint"), false);
eq("nothing but reprints means no price, never the reprint's", ((r) => [r.pence, r.viaName])(priceCard(lux, luxSales.filter((x) => x.itemPricePence < 5000))), [null, false]);
eq("the line is each side's own, or both together where one has too few", [knownCut(lux, [300, 600, 500], []), knownCut(lux, [300], [300, 1100, 1200]), knownCut({ ...lux, number: "010" }, [300, 600, 500], [])], [1010, 2222, null]);
eq("only cards that sell for well over their reprint are on the list", Object.entries(FAR_DEARER).filter(([k, [r, o]]) => k !== k.toLowerCase() || /\|0/.test(k) || o / r < 2.5 || o < 30), []);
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
ok("the page says whose price it is", ((page) => /uk: d\.ukLeads \|\| !!\(one && d\.bands\.picked\)/.test(page) && /sharePayload\.uk && " in the UK"/.test(page))(read("app/card/[q]/CardScreen.js")));

if (failed) { console.error(`check-ukprice: ${failed} failed`); process.exit(1); }
// Every reason the engine gives has words. 71 of 125 live card pages printed "highPostage" as it stands.
{
  const { readFileSync: file } = await import("node:fs"), { EXCLUSION_LABELS, shortLabel } = await import("../apps/public/lib/exclusions.js");
  const src = ["packages/core/pricing.js", "apps/public/lib/price.js"].map((f) => file(new URL(`../${f}`, import.meta.url), "utf8")).join("\n");
  const codes = [...new Set([...src.matchAll(/exclusionReason: "(\w+)"|return "([a-z]+[A-Z]\w+)"/g)].map((m) => m[1] || m[2]))];
  const bare = codes.filter((c) => !EXCLUSION_LABELS[c] || shortLabel(c) === "Left out");
  if (codes.length < 10 || bare.length) { console.error(`check-ukprice: no words for ${bare.join(", ") || "anything: the engine wasn't read"}`); process.exit(1); }
}
console.log("check-ukprice: ok");
