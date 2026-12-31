/**
 * Last Comp's market pages: what may be called a move, what may be posted,
 * and what a visitor's own lists may do.
 *
 *   node scripts/check-market.mjs      (or: npm run check)
 *
 * The engine cases are the shapes Cardmarket's real file threw up on
 * 26 Dec 2026, when the raw riser list was led by a Doduo "up 323%" with
 * copies on sale for pennies. A refusal matters more than an acceptance: a
 * wrong move is published under our name three times a day.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { judgeMove, wholeDays, indexSeries, fourWeeks, trimmedMean, pickDate, WHY } from "../apps/public/lib/market/signals.js";
import { buildMarket, indexDates, isBoardCard, isSleeper, guideEur, plainCards } from "../apps/public/lib/market/build.js";
import { laneForDate } from "../apps/public/lib/market/facts.js";
import { WEEK, buildPost, postsFor, slotTime } from "../apps/public/lib/market/posts.js";
import { weeklyFrom, weeksToDraw } from "../apps/public/lib/sold-weekly.js";
import { conditionLine, pickedPrice } from "../apps/public/lib/condition.js";
import { cleanHoldings, cleanWatch, parseCsv, readCollectionCsv, readCondition, summarise, toCsv, unitValue, worthOverTime } from "../apps/public/lib/collection.js";
import { cleanVisits, compareVisits, dayWords, localDay, rollVisits, snapshot } from "../apps/public/lib/since.js";
import { middleLine, mostPaid, soldMove, splitOdd } from "../apps/public/lib/sold-stats.js";
import { plotCards, STEADY } from "../apps/public/lib/market/plot.js";
import { MIN_SIDE, chartCards, soldBoards } from "../apps/public/lib/market/sold-board.js";
import { pctText, tone } from "../apps/public/lib/market/format.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
let failed = 0, ran = 0;
const ok = (name, cond) => { ran++; if (!cond) { failed++; console.error(`  ${name}`); } };
const eq = (name, got, want) => ok(`${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`, JSON.stringify(got) === JSON.stringify(want));

/* -- 1. what counts as a move -------------------------------------------- */
const day = (avg7, over = {}) => ({ avg1: avg7, avg7, avg30: avg7 * 0.95, trend: avg7, low: avg7 * 0.7, ...over });
const MOVES = [
  ["a clean rise", day(130), day(100), null],
  ["a clean fall", day(75, { avg30: 90, low: 50 }), day(100), null],
  ["up, with copies still at pennies", day(42, { low: 0.13 }), day(10), "cheapcopies"],
  ["down, but played copies explain it", day(60, { low: 8 }), day(100), "played"],
  ["up, trend hasn't moved", day(130, { trend: 101 }), day(100), "trend"],
  ["up, newest sales back at the old price", day(130, { avg1: 100 }), day(100), "latest"],
  ["the earlier average was the odd one", day(100), day(40, { trend: 100 }), "oddbase"],
  ["one sale is the whole month", { avg1: 90, avg7: 90, avg30: 90, trend: 88, low: 80 }, day(60), "onesale"],
  ["none for sale", day(130, { low: null }), day(100), "unlisted"],
  ["down, nobody selling that low", day(75, { avg30: 90, low: 95 }), day(100), "notcheaper"],
  ["doubled, asking prices didn't", day(210, { low: 72 }), day(100), "toobig"],
  ["no history", day(130), undefined, "nodata"],
  ["a wobble is always fine", day(101), day(100), null]
];
for (const [name, now, then, why] of MOVES) eq(name, judgeMove(now, then).why, why);
for (const why of new Set(MOVES.map((m) => m[3]).filter(Boolean))) ok(`${why} has words`, WHY[why]);
eq("missing base gives no percentage", judgeMove(day(10), { avg7: 0 }).pct, null);

/* -- 2. eras, index, dates ------------------------------------------------ */
eq("Base Set is vintage", laneForDate("1999-01-09"), "vintage");
eq("Skyridge is vintage", laneForDate("2003-05-12"), "vintage");
eq("Ruby & Sapphire is mid-era", laneForDate("2003-07-18"), "mid-era");
eq("Evolutions is mid-era", laneForDate("2016-11-02"), "mid-era");
eq("Sun & Moon is modern", laneForDate("2017-02-03"), "modern");
const dates = ["2026-12-12", "2026-12-19", "2026-12-26"];
const at = (avg7, low = avg7 * 0.7) => ({ avg7, low });
const flat = new Map(Array.from({ length: 40 }, (_, i) => [i + 1, new Map(dates.map((d, j) => [d, at(50 * (1 + j * 0.1))]))]));
eq("an index starts at 100 and follows its cards", indexSeries(flat, dates).points.map((p) => p.value), [100, 110, 120]);
flat.set(99, new Map([[dates[0], at(30)], [dates[1], at(3000)], [dates[2], at(30000)]]));
eq("one absurd card can't move it", indexSeries(flat, dates).points.map((p) => p.value), [100, 110, 120]);
flat.set(100, new Map([[dates[0], at(1)], [dates[2], at(900)]]));
eq("a card that got dear later is not in the basket", indexSeries(flat, dates).size, 41);
const odd = new Map([...flat, ...Array.from({ length: 60 }, (_, i) => [200 + i, new Map(dates.map((d, j) => [d, at(j ? 9000 : 1200, 85)]))])]);
eq("averages the copies for sale don't back up move nothing", indexSeries(odd, dates).points.map((p) => p.value), [100, 110, 120]);
const swing = new Map(Array.from({ length: 40 }, (_, i) => [i, new Map([[dates[0], at(100)], [dates[1], at(i % 2 ? 200 : 50)]])]));
eq("half doubling and half halving is no move", indexSeries(swing, dates.slice(0, 2)).points[1].value, 100);
const held = ["2026-11-29", "2026-12-05", "2026-12-07", "2026-12-12", "2026-12-20", "2026-12-27"];
eq("a missed night doesn't lose the week", indexDates(held, "2026-12-27"), ["2026-11-29", "2026-12-05", "2026-12-12", "2026-12-20", "2026-12-27"]);
eq("four weeks is counted in days", fourWeeks({ points: [["2026-11-15", 50], ["2026-11-29", 80], ["2026-12-20", 90], ["2026-12-27", 100]].map(([date, value]) => ({ date, value })) }), 0.25);
eq("and says nothing without that week", fourWeeks({ points: [{ date: "2026-11-15", value: 50 }, { date: "2026-12-27", value: 100 }] }), null);
eq("too few cards is no index", indexSeries(new Map([...flat].slice(0, 5)), dates), null);
const cut = new Map([...flat].map(([id, p], i) => [id, i < 30 ? p : new Map([...p].filter(([d]) => d !== dates[1]))]).map(([id, p], i) => [id, i < 15 ? p : new Map([...p].filter(([d]) => d !== dates[1]))]));
eq("a night only partly saved is left out of the line", indexSeries(cut, dates, { min: 10 }).points.map((p) => p.date), [dates[0], dates[2]]);
eq("the real days of December 2026", [...wholeDays(new Map([["08", 6604], ["15", 11058], ["19", 9200], ["20", 9583], ["22", 755], ["27", 11119], ["28", 7135], ["old", 10851]]))], ["15", "27", "old"]);
eq("trimmed mean of nothing", trimmedMean([]), null);
eq("a missed night uses the day beside it", pickDate(["2026-12-18", "2026-11-26"], "2026-12-26", 7), "2026-12-18");
eq("a long gap uses nothing", pickDate(["2026-11-01"], "2026-12-26", 7), null);
eq("guide figure is the 7-day average", guideEur({ avg7: 5, trend: 9 }), 5);
eq("and falls back to trend", guideEur({ avg7: 0, trend: 9 }), 9);

/* -- 3. the boards -------------------------------------------------------- */
const card = (id, name, over = {}) => ({ cardmarket_id: id, name, collector_number: String(id), expansion: "Base Set", expansion_code: "BS", game: "pokemon", language: "English", rarity: "Rare", image_small: null, ...over });
ok("a single is a board card", isBoardCard(card(1, "Gengar")));
ok("another game's isn't", !isBoardCard(card(1, "Gengar", { game: "magic" })));
ok("a card with no number isn't", !isBoardCard(card(1, "Booster Box", { collector_number: null })));
const rows = Array.from({ length: 12 }, (_, i) => card(i + 1, i < 5 ? "Pikachu" : `Card ${i}`));
const latest = new Map(rows.map((r, i) => [r.cardmarket_id, day(100 + 5 * (i + 1))]));
latest.set(12, day(4)); // under the floor
const base = new Map(rows.map((r) => [r.cardmarket_id, day(r.cardmarket_id === 12 ? 2 : 100)]));
const built = buildMarket({ rows, latest, past: { week: base, month: base, quarter: null }, series: new Map(), dates, windows: {}, asOf: "2026-12-26", rate: 0.85, factsFor: () => ({ artist: "Test Artist", released: "1999-01-09", lane: "vintage" }) });
const up = built.snapshot.boards.all.week.up;
eq("risers are biggest first", up.map((r) => r.pct), [...up.map((r) => r.pct)].sort((a, b) => b - a));
ok("two printings of a name at most", up.filter((r) => r.name === "Pikachu").length === 2);
ok("nothing under the floor", !up.some((r) => r.id === 12));
eq("pounds, at the day's rate", up[0].pence, Math.round(155 * 0.85 * 100));
eq("an era's board is its own", built.snapshot.boards.modern.week.up, []);
// Real rows: five Charmanders share one page, and it prices the 10c common.
const twin = (id, name, number, rarity, expansion) => card(id, name, { collector_number: number, rarity, expansion });
const TWINS = [
  twin(720366, "Charmander", "004", "Promo", "151"), twin(733599, "Charmander", "004", "Common", "151"), twin(794909, "Charmander", "004", "Promo", "151"),
  twin(733763, "Charmander", "168", "Illustration Rare", "151"),
  twin(720951, "Mew ex", "205", "Fixed", "151"), twin(733800, "Mew ex", "205", "Secret Rare", "151"), twin(814545, "Mew ex", "205", "Oversized", "151"),
  twin(660224, "Charizard", "4", "Holo Rare", "Base Set"), twin(273699, "Charizard", "4", "Holo Rare", "Base Set"),
  twin(799710, "Magneton", "159", "Promo", "SV Black Star Promos"), twin(796935, "Magneton", "159", "Promo", "SV Black Star Promos")
];
eq("one product a page, and it is the ordinary card", [...plainCards(TWINS)].sort((a, b) => a - b), [273699, 733599, 733763, 733800, 796935]);
const worth = TWINS.filter((r) => r.cardmarket_id !== 733599); // under €1, so never in the priced rows
const then = new Map(worth.map((r) => [r.cardmarket_id, day(100)])), one = buildMarket({ rows: worth, catalogue: TWINS, latest: new Map(worth.map((r) => [r.cardmarket_id, day(130)])), past: { week: then, month: then, quarter: null }, series: new Map(), dates, windows: {}, asOf: "2026-12-26", rate: 0.85, factsFor: () => ({ artist: null, released: null, lane: null }) });
eq("a promo isn't on a board under the common's page", one.snapshot.boards.all.week.up.map((r) => r.id).sort((a, b) => a - b), [273699, 733763, 733800, 796935]);
eq("nor in the list of cards", one.cards.map((c) => c.cardmarket_id).sort((a, b) => a - b), [273699, 733763, 733800, 796935]);
eq("and how many were left out is kept", one.snapshot.counts.copies, 6);
ok("the build hands over the whole catalogue", /buildMarket\(\{ rows, catalogue,/.test(read("scripts/build-market.mjs")));
// 2026-12-29: a second run in a day left 1,672 of the first one's rows behind.
ok("a second build in a day takes out what the first one saved and it doesn't", /gone = stored\.filter\(\(id\) => !have\.has\(id\)\)[\s\S]{0,120}remove\("market_cards", `cardmarket_id=in\./.test(read("scripts/build-market.mjs")));
const steady = { eur: 26, now: { low: 20 }, then: { quarter: { avg7: 20, low: 15 }, month: { avg7: 23 }, week: { avg7: 25 } }, moves: { quarter: { ok: true }, month: { ok: true } } };
ok("steady climbing is a sleeper", isSleeper(steady));
ok("one big jump isn't", !isSleeper({ ...steady, then: { ...steady.then, month: { avg7: 20 }, week: { avg7: 20 } }, eur: 40 }));
ok("a dip on the way isn't", !isSleeper({ ...steady, then: { ...steady.then, week: { avg7: 22 } } }));

/* -- 4. posts ------------------------------------------------------------- */
eq("seven days", Object.keys(WEEK).length, 7);
for (const [d, kinds] of Object.entries(WEEK)) ok(`day ${d} has three different posts`, new Set(kinds).size === 3);
const s = built.snapshot;
for (const kind of new Set(Object.values(WEEK).flat())) {
  const p = buildPost(s, kind);
  if (!p) continue;
  ok(`${kind} fits X`, [...p.captions.x].length <= 280);
  for (const c of Object.values(p.captions)) {
    ok(`${kind} is dated`, c.includes("26 Dec 2026"));
    ok(`${kind} says it isn't advice`, /not advice/.test(c));
    ok(`${kind} carries no eBay link`, !/ebay/i.test(c));
    ok(`${kind} has no holes`, !/undefined|null|NaN/.test(c));
  }
}
ok("a board with two rows is no post", buildPost({ ...s, boards: { ...s.boards, all: { week: { up: up.slice(0, 2), down: [] }, month: { up: [], down: [] } } } }, "movers") === null);
eq("an unknown post is nothing", [buildPost(s, "nope"), buildPost(s, "constructor")], [null, null]);
eq("a Saturday is Saturday's list", postsFor(s).map((x) => x.kind), WEEK[6]);
eq("18:30 in December is 18:30 UTC", slotTime("2026-12-26", "18:30").toISOString(), "2026-12-26T18:30:00.000Z");
eq("18:30 in July is 17:30 UTC", slotTime("2027-07-01", "18:30").toISOString(), "2027-07-01T17:30:00.000Z");
eq("percentages", [pctText(0.123), pctText(-0.5), pctText(null), tone(0)], ["+12%", "−50%", "—", "flat"]);

/* -- 5. a visitor's own lists --------------------------------------------- */
eq("junk is dropped", cleanWatch([null, {}, { id: "x", name: "A" }, { id: 5, name: "Ok" }, { id: 5, name: "Again" }]).map((w) => w.id), [5]);
eq("a picture must be https", cleanWatch([{ id: 1, name: "A", image: "javascript:alert(1)" }])[0].image, null);
const [h, slab, noCost] = cleanHoldings([{ id: 1, name: "A", qty: 2, costPence: 1000 }, { id: 2, name: "B", condition: "Graded", costPence: 5000 }, { id: 3, name: "C" }]);
const live = new Map([[1, { soldPence: 1500, guidePence: 900 }], [2, { soldPence: 2000, guidePence: 2000 }], [3, { soldPence: null, guidePence: 700 }]]);
eq("sold beats guide", unitValue(h, live.get(1)), { pence: 1500, from: "sold" });
eq("yours beats both", unitValue({ ...h, ownPence: 1 }, live.get(1)), { pence: 1, from: "own" });
eq("a slab is never given a raw price", unitValue(slab, live.get(2)), { pence: null, from: "graded" });
const t = summarise([h, slab, noCost], live);
eq("totals", [t.valuePence, t.gainPence, t.gainPct, t.unvalued], [3700, 1000, 0.5, 1]);
eq("nothing costed is no percentage", summarise([noCost], live).gainPct, null);
eq("a missing week isn't a loss", worthOverTime([h], { dates: ["a", "b", "c"], series: { 1: [null, 100, null] } }, live).points.map((p) => p.value), [3000, 3000, 3000]);
const file = toCsv(cleanHoldings([{ id: 7, name: 'Mr. "Mime", the\nfirst', number: "4/99", set: "=cmd()", qty: 3, condition: "LP", costPence: 1234, ownPence: 99 }]), new Map());
const [back] = readCollectionCsv(file).rows;
eq("a saved file loads back", [back.id, back.name, back.number, back.set, back.qty, back.condition, back.costPence, back.ownPence], [7, 'Mr. "Mime", the\nfirst', "4/99", "=cmd()", 3, "LP", 1234, 99]);
{
  const vs = [{ printing: "plain", pence: 228, used: 54 }, { printing: "reverse", low: 99, high: 146 }, { printing: "pokeball" }, { printing: "masterball", pence: 6520, used: 27 }];
  const c = new Map([[1, { soldPence: 228, soldUk: true, guidePence: 60, versions: vs }]]), of = (printing, more = {}) => cleanHoldings([{ id: 1, name: "Umbreon", key: "u", qty: 1, printing, ...more }])[0];
  const v = (h) => unitValue(h, c.get(1));
  eq("each version has its own price", [v(of("plain")), v(of("masterball"))], [{ pence: 228, from: "sold" }, { pence: 6520, from: "sold" }]);
  eq("a version that hardly sells is a rough guide", v(of("reverse")), { pence: 123, from: "range" });
  eq("and never the ordinary copy's price or guide", [v(of("pokeball")), unitValue(of("reverse"), { soldPence: 228, guidePence: 60, versions: null })], [{ pence: null, from: "none" }, { pence: null, from: "none" }]);
  eq("an ordinary common has the guide price first, the rough one last", [{ guidePence: 5 }, {}].map((x) => unitValue(of("plain"), { ...x, versions: [{ printing: "plain", low: 99, high: 124 }] })), [{ pence: 5, from: "guide" }, { pence: 112, from: "range" }]);
  eq("a graded Master Ball is still a slab", v(of("masterball", { condition: "Graded" })), { pence: null, from: "graded" });
  eq("a row from before versions is the ordinary copy", [of(undefined).printing, of("gold").printing], ["plain", "plain"]);
  eq("the totals add every kind", [summarise([of("plain"), of("reverse"), of("masterball")], c).valuePence, summarise([of("reverse")], c).rangePence], [6871, 123]);
  {
    const wk = { dates: ["a", "b", "c"], series: { 1: [30, 60, 60] }, sold: { 1: { plain: [100, null, 200], masterball: [5000, 6000, 5000] } } };
    const line = (hs, w = wk) => { const r = worthOverTime(hs, w, c); return [r.points.map((p) => p.value), r.sales, r.guide, r.level]; };
    eq("the line follows that version's own sales", [line([of("plain")]), line([of("masterball")])], [[[114, 114, 228], 1, 0, 0], [[6520, 7824, 6520], 1, 0, 0]]);
    eq("without sales, the guide's movement at today's price", line([of("plain")], { ...wk, sold: {} }), [[114, 228, 228], 0, 1, 0]);
    eq("another version never follows the ordinary guide", line([of("masterball"), of("plain")], { ...wk, sold: {} }), [[6634, 6748, 6748], 0, 1, 1]);
    const mix = [of("plain", { qty: 3 }), of("reverse"), of("masterball"), of("plain", { ownPence: 999 }), of("pokeball")];
    eq("the line ends on the total", line(mix)[0].at(-1), summarise(mix, c).valuePence);
    eq("nothing with a history is no line", line([of("reverse")])[0], []);
    const S = (...xs) => xs.map(([on, pence], i) => ({ id: i, on, pence })), days = ["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22"];
    eq("a week is the middle of recent sales, and nothing under three", weeklyFrom(S(["2026-11-20", 100], ["2026-12-02", 120], ["2026-12-03", 110], ["2026-12-14", 200], ["2026-12-20", 200]), days), [null, 110, 120, 160]);
    eq("two sales are no line, nor is one sale seen three times", [weeklyFrom(S(["2026-11-20", 100], ["2026-11-21", 100]), days), weeklyFrom([1, 1, 1].map((id) => ({ id, on: "2026-11-20", pence: 100 })), days)], [null, null]);
    eq("a week miles off the newest is dropped", weeklyFrom(S(["2026-11-01", 900], ["2026-11-02", 900], ["2026-11-03", 900], ["2026-12-04", 100], ["2026-12-05", 100], ["2026-12-06", 100]), days), [null, 100, 100, 100]);
    eq("13 weeks to start, longer each week, never past the guide's", ["2026-12-29", "2027-01-06", "2027-06-01"].map((d) => weeksToDraw(Date.parse(d))), [13, 14, 17]);
  }
  eq("the version is in the file and comes back", readCollectionCsv(toCsv([of("masterball")], c)).rows[0].printing, "masterball");
  eq("another app's words for it", ["Reverse Holofoil", "Normal", "Holofoil", "Poké Ball Pattern", "Master Ball Reverse Holo", ""].map((x) => readCollectionCsv(`Name,Printing\nA,${x}`).rows[0].printing), ["reverse", "plain", "plain", "pokeball", "masterball", "plain"]);
  const then = { date: "2026-12-22", rows: snapshot([of("plain")], c) };
  eq("changing the version isn't a move", compareVisits(then, [of("masterball")], c), null);
  eq("a visit from before versions still compares", compareVisits({ ...then, rows: then.rows.map(({ printing, ...r }) => ({ ...r, pence: 128 })) }, [of("plain")], c).deltaPence, 100);
  eq("a rough guide never moves", snapshot([of("reverse")], c), []);
}
ok("a formula is defused", file.includes("'=cmd()"));
eq("another app's columns", readCollectionCsv("Product Name,Card Number,Set,Card Condition,Average Cost Paid,Quantity,Grade\nGengar,5/62,Fossil,Lightly Played,£12.50,2,Ungraded").rows[0], { id: null, name: "Gengar", number: "5/62", set: "Fossil", qty: 2, condition: "LP", printing: "plain", costPence: 1250, ownPence: null });
ok("a file without names is refused", readCollectionCsv("a,b\n1,2").error);
eq("grades", [readCondition("Near Mint", "PSA 10"), readCondition("Near Mint", "Ungraded"), readCondition("Heavily Played")], ["Graded", "NM", "HP"]);
eq("other apps' conditions, and never a guess", ["Played", "Near Mint or Better", "Excellent", "Good", "Poor", "PL", "NM", "", "Holo", "Unplayed"].map((c) => readCondition(c)), ["Played", "NM", "LP", "MP", "DMG", "Played", "NM", "Unknown", "Unknown", "Unknown"]);
eq("Card No. is a number", readCollectionCsv("Name,Card No.\nGengar,5").rows[0].number, "5");
{
  const of = (over) => cleanHoldings([{ id: 1, name: "Gyarados", key: "g", qty: 1, ...over }])[0];
  const byCondition = { "near-mint": 13900, "lightly-played": 6000, "heavily-played": 1500 };
  const full = { soldPence: 9000, soldUk: true, guidePence: 7000, byCondition }, bare = { ...full, byCondition: null };
  eq("a worn copy is at its own condition's price", ["LP", "HP"].map((condition) => unitValue(of({ condition }), full)), [{ pence: 6000, from: "sold", band: "lightly-played" }, { pence: 1500, from: "sold", band: "heavily-played" }]);
  eq("and never at another's: no MP price, \"Played\" and damaged are said", ["MP", "Played", "DMG"].map((condition) => unitValue(of({ condition }), full)), Array(3).fill({ pence: 9000, from: "sold", unadjusted: true }));
  eq("no played price is said, never discounted", unitValue(of({ condition: "HP" }), bare), { pence: 9000, from: "sold", unadjusted: true });
  eq("nor is a guide price", unitValue(of({ condition: "LP" }), { guidePence: 700 }), { pence: 700, from: "guide", unadjusted: true });
  eq("another version never takes the ordinary copy's played price", unitValue(of({ condition: "LP", printing: "reverse" }), { ...full, versions: [{ printing: "reverse", pence: 800 }] }), { pence: 800, from: "sold", unadjusted: true });
  eq("near mint only when its owner said so", [of({ condition: "NM" }), of({ condition: "NM", said: true }), of({})].map((h) => unitValue(h, full).pence), [9000, 13900, 9000]);
  eq("your own figure needs no warning", unitValue(of({ condition: "HP", ownPence: 5 }), bare), { pence: 5, from: "own" });
  const sum = summarise([of({ condition: "HP", qty: 2 }), of({ condition: "NM" })], new Map([[1, bare]]));
  eq("the total says how much of it is worn", [sum.valuePence, sum.worn, sum.wornPence], [27000, 2, 18000]);
  eq("not set stays not set through a file", readCollectionCsv(toCsv([of({})])).rows[0].condition, "Unknown");
  const l = new Map([[1, full]]), then = { date: "2026-12-22", rows: snapshot([of({ condition: "NM" })], l) };
  eq("saying it's near mint isn't a gain", compareVisits(then, [of({ condition: "NM", said: true })], l), null);
  eq("a card that never said compares across the change", compareVisits(then, [of({})], new Map([[1, { ...full, soldPence: 9900 }]])).deltaPence, 900);
}
{
  const b = (pence, used) => ({ pence, used }), uk = { by: { "near-mint": b(39415, 4), "heavily-played": b(10270, 6) }, why: { "lightly-played": "few", "moderately-played": "odd" }, picked: true }, all = { by: { "near-mint": b(94071, 9), "lightly-played": b(39006, 5) }, why: {}, less: 60 };
  eq("the condition picked is the price", ["heavily-played", "near-mint", "lightly-played", "played", null].map((k) => pickedPrice(k, uk)).concat(pickedPrice("near-mint", null)), [b(10270, 6), b(39415, 4), null, null, null, null]);
  eq("priced, it needs no line", [conditionLine("heavily-played", uk, null), conditionLine("near-mint", uk, all)], [null, null]);
  ok("overseas sales give the gap and never a price", /59% less/.test(conditionLine("lightly-played", null, all)) && ![null, "lightly-played", "near-mint", "heavily-played"].some((a) => conditionLine(a, null, all).includes("£")));
  ok("nor a gap for a condition they don't have", !/%/.test(conditionLine("moderately-played", null, all)));
  ok("nobody said", /^We don't have a price for moderately played/.test(conditionLine("moderately-played", null, null)));
  ok("too few when we asked eBay, and one that doesn't fit", /^Fewer than three UK sellers sold one as lightly played/.test(conditionLine("lightly-played", uk, null)) && /don't fit/.test(conditionLine("moderately-played", uk, null)));
  ok("enough said, but no gap, isn't too few", !/too few/i.test(conditionLine("lightly-played", null, null, true)));
  eq("not asked and nothing to say is no line", [conditionLine(null, null, null), conditionLine(null, uk, null)], [null, null]);
}
eq("quoted commas", parseCsv('a,"b,c"\r\n'), [["a", "b,c"]]);

/* -- what moved since the last visit --------------------------------------- */
{
  const hold = (over = {}) => cleanHoldings([{ id: 1, name: "A", key: "a", qty: 2, ...over }])[0];
  const uk = (pence) => new Map([[1, { soldPence: pence, soldUk: true, guidePence: 500 }]]);
  const visit = (h, l) => ({ date: "2026-12-22", rows: snapshot([h], l) });
  const was = visit(hold(), uk(1000));
  const move = (h, l, from = was) => compareVisits(from, Array.isArray(h) ? h : [h], l);
  eq("a price going up is the move, times the copies", [move(hold(), uk(1700)).deltaPence, move(hold(), uk(1700)).movers.map((m) => [m.qty, m.wasPence, m.pence, m.source])], [1400, [[2, 1000, 1700, "UK sold"]]]);
  eq("and going down", move(hold(), uk(600)).deltaPence, -800);
  for (const [why, h, l] of [
    ["another copy", hold({ qty: 3 }), uk(1700)], ["one fewer", hold({ qty: 1 }), uk(1700)], ["a changed condition", hold({ condition: "LP" }), uk(1700)],
    ["now a slab", hold({ condition: "Graded" }), uk(1700)], ["your own figure", hold({ ownPence: 1700 }), uk(1700)],
    ["sold price to guide price", hold(), new Map([[1, { soldPence: null, guidePence: 1700 }]])],
    ["UK sellers to everyone", hold(), new Map([[1, { soldPence: 1700, soldUk: false }]])],
    ["no price now", hold(), new Map()], ["a new row", hold({ key: "b" }), uk(1700)], ["another card under the key", { ...hold(), id: 9 }, new Map([[9, { soldPence: 1700, soldUk: true }]])]
  ]) eq(`${why} isn't a move`, move(h, l), null);
  eq("no price last time isn't a move", compareVisits(visit(hold(), new Map()), [hold()], uk(1700)), null);
  const added = move([hold(), hold({ key: "new", qty: 5 })], uk(1100));
  eq("cards added since are counted as left out, never as a gain", [added.deltaPence, added.compared, added.total], [200, 2, 7]);
  eq("two and a half times the price is a mistake, both ways", [move(hold(), uk(2600)), move(hold(), uk(390))], [null, null]);
  ok("pennies are no real change, and name nobody", move(hold(), uk(1040)).flat && !move(hold(), uk(1040)).movers.length);
  ok("nor is a pound or two on a big collection", compareVisits(visit(hold(), uk(100000)), [hold()], uk(100400)).flat);

  const day = (visits, date, pence) => rollVisits(visits, snapshot([hold()], uk(pence)), date);
  let v = day(null, "2026-12-22", 1000);
  eq("a first visit has nothing to compare", v.prev, null);
  v = day(day(day(v, "2026-12-26", 1500), "2026-12-26", 1600), "2026-12-26", 1700);
  eq("coming back the same day keeps the old baseline", [v.prev.date, v.prev.rows[0].pence, v.last.rows[0].pence], ["2026-12-22", 1000, 1700]);
  eq("the next day compares with the last thing seen", (({ prev }) => [prev.date, prev.rows[0].pence])(day(v, "2026-12-27", 1700)), ["2026-12-26", 1700]);
  eq("a clock put back starts again", day(v, "2026-12-20", 1000).prev, null);
  eq("a removed card is forgotten", rollVisits(v, [], "2026-12-27", new Set()).prev.rows, []);
  eq("junk is no baseline", [cleanVisits("x"), cleanVisits({ prev: { date: "soon", rows: [] }, last: { date: "2026-12-22", rows: [null, { key: "a" }] } })], [{ prev: null, last: null }, { prev: null, last: { date: "2026-12-22", rows: [] } }]);
  eq("the day in words", ["2026-12-27", "2026-12-22", "2026-12-21", "2025-12-30"].map((d) => dayWords(d, "2026-12-28")), ["yesterday", "Tuesday", "21 December", "30 December 2025"]);
  eq("the visitor's day, not London's or UTC's", localDay(new Date(2026, 11, 28, 0, 5)), "2026-12-28");
}

/* -- the sales chart on a card page --------------------------------------- */
const T0 = Date.parse("2026-12-26T12:00:00Z");
const sold = (...rows) => rows.map(([pence, ago]) => ({ pence, t: T0 - ago * 86400000 }));
{
  const nine = sold([900, 1], [100, 2], [500, 3], [510, 4], [520, 5], [530, 6], [540, 7], [550, 8], [560, 9]);
  eq("most people paid drops the odd one at each end", mostPaid(nine), { lo: 500, hi: 560 });
  eq("four sales can't say what most people paid", mostPaid(nine.slice(0, 4)), null);
}
eq("a move needs four sales each side", soldMove(sold([100, 1], [100, 2], [100, 3], [100, 40], [100, 41], [100, 42], [100, 43]), T0), null);
eq("a move is the middle of each side", soldMove(sold([110, 1], [110, 2], [110, 3], [999, 4], [100, 40], [100, 41], [100, 42], [1, 43]), T0), { pct: 110 / 100 - 1, was: 100, is: 110 });

{
  // The front page's chart: a card's place is a fact, so one is left off rather than moved.
  const c = (id, pct, pence, image = "x") => ({ id, pct, pence, image, name: `Card ${id}` });
  const board = {
    up: [c(1, 0.8, 5000), c(2, 0.79, 5100), c(3, 0.3, 900), c(4, 0.2, 90000), c(5, 0.5, 700, null)], down: [c(6, -0.4, 2000), c(7, -0.1, 40000)],
    dear: [c(8, 0.002, 200000), c(4, 0.2, 90000), c(9, null, 100000)]
  };
  const p = plotCards(board);
  const ids = p.points.map((x) => x.id).sort();
  eq("each card once, none on top of another, none without a picture or a move", ids, [1, 3, 4, 6, 7, 8]);
  ok("every point is inside the plot", p.points.every((q) => q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1));
  const at = Object.fromEntries(p.points.map((q) => [q.id, q]));
  ok("risers right, fallers left, dearer higher", at[1].x > at[3].x && at[3].x > 0.5 && at[7].x < 0.5 && at[6].x < at[7].x && at[8].y < at[4].y && at[4].y < at[1].y);
  ok("a card that held still sits in the steady band", Math.abs(at[8].pct) < STEADY && at[8].x > p.steady[0] && at[8].x < p.steady[1]);
  ok("a phone shows some of the same cards", p.points.some((q) => q.phone) && p.points.filter((q) => q.phone).length <= 9);
  eq("too few cards is no chart", plotCards({ up: [c(1, 0.5, 500)], down: [] }), null);
}

{
  // The number on the front page is the one the card's own page leads with, and so is the way it went.
  const at = "2026-12-28T08:00:00Z", now = Date.parse("2026-12-29T08:00:00Z"), day = (ago) => new Date(Date.parse(at) - ago * 86400000).toISOString().slice(0, 10);
  const item = (id, extra) => ({ id, q: `card ${id}`, name: `Card ${id}`, number: "1", set_name: "151", image: "https://x/y.webp", released: "2023-09-22", pence: 12900, ...extra });
  const look = (extra) => ({ pence: 8877, used: 34, uk_pence: 8877, uk_used: 34, kept: 60, looked_at: at, ...extra });
  const sides = (n, is, was) => [...Array.from({ length: n }, (_, i) => ({ sold_on: day(2 + i), pence: is })), ...Array.from({ length: n }, (_, i) => ({ sold_on: day(40 + i), pence: was }))];
  const items = [item(1), item(2), item(3), item(4), item(5, { released: "1999-01-09" })];
  const looks = new Map([[1, look()], [2, look({ pence: 11803 })], [3, look({ looked_at: "2026-11-01T08:00:00Z" })], [4, look()], [5, look()]]);
  const cards = chartCards(items, looks, now);
  eq("a price led by overseas sellers, or an old one, isn't on the chart", cards.map((x) => x.id), [1, 4, 5]);
  const b = soldBoards(cards, new Map([[1, sides(MIN_SIDE, 9000, 10000)], [4, sides(MIN_SIDE - 1, 9000, 1000)], [5, [...sides(MIN_SIDE, 12000, 10000), ...Array.from({ length: 40 }, () => ({ sold_on: day(100), pence: 1 }))]]]));
  eq("the price is eBay's, never the guide's", b.boards.all.down.map((x) => [x.id, x.pence, x.pct]), [[1, 8877, -0.1]]);
  eq("too few sales either side says nothing, and nothing past 90 days counts", b.boards.all.up.map((x) => [x.id, x.pct]), [[5, 0.2]]);
  eq("each era has its own", [b.boards.modern.dear.map((x) => x.id), b.boards.vintage.dear.map((x) => x.id), b.cards], [[1], [5], 2]);
  eq("no sales is no chart", soldBoards(cards, new Map()), null);
  const page = read("apps/public/app/page.js");
  ok("the front page's chart and lists are eBay's", /plotCards\(sold\.boards\[key\]\)/.test(page) && /rows=\{month\.up\}/.test(page) && !/s\.boards/.test(page));
}

/* -- 6. what these pages must never do ------------------------------------ */
const walk = (d) => readdirSync(join(ROOT, d)).flatMap((n) => { const p = join(d, n); return statSync(join(ROOT, p)).isDirectory() ? walk(p) : p.endsWith(".js") ? [p] : []; });
const PUBLIC = "apps/public/";
const files = [...["app/market", "app/artist", "app/post", "app/wishlist", "app/collection", "app/posts.xml", "app/api/cards", "app/api/history", "app/api/worth", "lib/market"].flatMap((d) => walk(PUBLIC + d)), PUBLIC + "app/page.js", PUBLIC + "app/CardChart.js", PUBLIC + "app/Pct.js", PUBLIC + "app/KeepButtons.js", PUBLIC + "app/AddCard.js", PUBLIC + "lib/use-live.js", PUBLIC + "lib/collection.js", PUBLIC + "lib/sold-weekly.js", PUBLIC + "lib/since.js"];
for (const f of files) {
  const src = read(f);
  ok(`${f} can't spend a SoldComps request`, !/api\/price|fetchSoldComps|soldcomps\.js|SOLDCOMPS_API/.test(src));
  if (!/^\s*["']use client/.test(src) && f.includes("/app/")) ok(`${f} (server) doesn't read the device's lists`, !/lib\/collection/.test(src));
}
ok("what someone owns never leaves the device", !/method:\s*["']POST|sendBeacon/.test(files.map(read).join("\n")));
// The Studio is ours, behind a password, and has a check of its own.
ok("the studio isn't for the index", /index: false/.test(read(PUBLIC + "app/studio/page.js")));
ok("card pictures on a post come through the one loader", /loadArt\(r\.image \|\| extra/.test(read(PUBLIC + "app/post/[date]/[kind]/[shape]/route.js")) && !/src=\{r\.image/.test(read(PUBLIC + "app/post/[date]/[kind]/[shape]/route.js")));
ok("the front page carries no hand-typed price", !/£\d/.test(read(PUBLIC + "app/page.js").replace(/\/\/.*$/gm, "")));
ok("the era facts stay on the server", !walk(PUBLIC + "app").some((f) => /^\s*["']use client/.test(read(f)) && /market\/(facts|build|read)/.test(read(f))));

/* -- found by the launch rehearsal -------------------------------------------------------- */
{
  const daily = Array.from({ length: 170 }, (_, i) => new Date(Date.parse("2026-12-27") - i * 86400000).toISOString().slice(0, 10)).reverse();
  const line = indexDates(daily, "2026-12-27");
  ok("the index is a point a week and ends today", line.length === 18 && line.at(-1) === "2026-12-27" && line.at(-2) === "2026-12-20");
  // Past 120 days the app keeps Sundays only, which used to make the line longer on a Sunday than any other day.
  const kept = (today) => daily.filter((d) => d <= today && (Date.parse(today) - Date.parse(d) <= 120 * 86400000 || new Date(d).getUTCDay() === 0));
  eq("and is as long whichever day it is", indexDates(kept("2026-12-26"), "2026-12-26").length, indexDates(kept("2026-12-27"), "2026-12-27").length);
  eq("a day nobody pulled still gets today's point", indexDates(["2026-12-13", "2026-12-20"], "2026-12-27"), ["2026-12-13", "2026-12-20", "2026-12-27"]);
}
const job = readFileSync(new URL("./build-market.mjs", import.meta.url), "utf8");
ok("half a price pull can't replace a full table", /cards\.length < Math\.max\(1000, stored\.length \* 0\.6\)/.test(job));
ok("a card with no price today doesn't keep its last one", /remove\("market_cards", `as_of=lt\./.test(job));
ok("a missing migration is one plain line", /err\.missing/.test(job) && /052_market\.sql/.test(job));
const m052 = readFileSync(new URL("../supabase/migrations/052_market.sql", import.meta.url), "utf8");
ok("a visitor's key can't wipe the price history", /revoke execute on function %s from public, anon, authenticated/.test(m052) && /prune_price_history\(integer\)/.test(m052) && /prune_public_price_page\(\)/.test(m052));
for (const f of ["read.js", "items.js"]) {
  const src = read(PUBLIC + "lib/market/" + f);
  ok(`${f}: past the last page is an empty page, not "not ready"`, /if \(pastTheEnd\(error\)\) return \{ rows: \[\], total: 0 \};\s+if \(error\)/.test(src));
  ok(`${f}: an empty table is "not ready", not "nothing matches"`, /if \(!count && !\[/.test(src));
}
ok("a hook that asks a question doesn't get a full stop as well", ["index", "movers", "month-down"].some((k) => buildPost(s, k)) && !["index", "movers", "month-down"].map((k) => ({ post: buildPost(s, k) })).some(({ post }) => post && /[?!]\./.test(post.captions.long.split("\n")[0])));

{
  const d = (n) => Date.UTC(2026, 11, n);
  // Mega Gengar ex 284 on 27 Dec 2026, day of December and pounds.
  const gengar = [[26, 549.99], [24, 550.08], [24, 670.72], [23, 594.94], [23, 506.84], [22, 503], [19, 496.84], [16, 924.7], [16, 618.7], [15, 505.84], [14, 598.3], [14, 503], [14, 720.7], [14, 215.36], [13, 523.62], [13, 577.9], [11, 533.74], [10, 500]]
    .map(([n, p]) => ({ t: Date.UTC(2026, 11, n), pence: Math.round(p * 100) }));
  const odd = (s) => splitOdd(s).odd.map((x) => x.pence).sort((a, b) => a - b);
  eq("two sales miles off the rest aren't drawn", odd(gengar), [21536, 92470]);
  eq("and every sale is drawn or named", splitOdd(gengar).drawn.length + 2, gengar.length);
  eq("a card that is really climbing keeps its newest sales", odd(Array.from({ length: 16 }, (_, i) => ({ t: Date.UTC(2026, 10, i * 3 + 1), pence: Math.round(1000 * 1.12 ** i) }))), []);
  eq("seven sales can't say which is odd", odd(gengar.slice(7, 14)), []);
  eq("a card that sells at two prices has no odd ones", odd(Array.from({ length: 12 }, (_, i) => ({ t: Date.UTC(2026, 11, i + 1), pence: i % 3 ? 1000 : 3000 }))), []);
  const line = middleLine([[8, 500], [8, 900], [8, 200], [9, 510], [12, 520], [12, 530]].map(([n, pence]) => ({ t: d(n), pence })));
  ok("the chart line has one point a day, so it never goes straight up", line.length === 3 && new Set(line.map((p) => p.t)).size === 3);
  ok("up 300% is refused even with asking prices up", judgeMove({ avg1: 402, avg7: 402, avg30: 300, trend: 380, low: 260 }, { avg7: 100, trend: 100, low: 100 }).why === "huge");
  ok("up 120% needs asking prices up 40%, not a quarter", judgeMove({ avg1: 220, avg7: 220, avg30: 190, trend: 210, low: 130 }, { avg7: 100, trend: 100, low: 100 }).why === "toobig");
}

if (failed) { console.error(`\nmarket: ${failed} of ${ran} failed`); process.exit(1); }
console.log(`market: ${ran} cases hold.`);
