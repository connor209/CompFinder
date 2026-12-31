/**
 * A price for each of the four conditions on eBay's own list, and what accepted
 * Best Offers really went for.
 *
 *   node scripts/check-conditions.mjs      (or: npm run check)
 */
import { readFileSync } from "node:fs";
import { CONDITION_FILTERS, GOOD_FOR_DAYS, conditionLook, conditionParams, keptBands, overlap } from "../apps/public/lib/card-condition.js";
import { applyOffers, markOffers, offerRows } from "../apps/public/lib/offers.js";
import { keptConditions, offersFor } from "../apps/public/lib/condition-store.js";
import { DAY_MOST, EVERY_DAYS, MOST_EACH, dueCards, filterWorks, roomFor } from "./lib/conditions.mjs";
import { gradingSides } from "../apps/public/lib/grading.js";
import { plainWarning } from "../apps/public/lib/caveats.js";
import { noteFor } from "../apps/public/lib/sale-note.js";

let failures = 0, ran = 0;
const eq = (what, got, want) => { ran++; if (JSON.stringify(got) !== JSON.stringify(want)) { failures++; console.error(`  ${what}: wanted ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); } };
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const NOW = Date.now(), day = (d) => new Date(NOW - d * 86400000).toISOString();

/* -- the search ------------------------------------------------------------- */
// "Lightly played" is taken without an error and filters nothing (31 Dec 2026).
eq("eBay's words, capitals and all", CONDITION_FILTERS, { nm: "Near Mint or Better", played: "Lightly Played (Excellent)|Moderately Played (Very Good)|Heavily Played (Poor)", lp: "Lightly Played (Excellent)", mp: "Moderately Played (Very Good)" });
const sent = new URLSearchParams(conditionParams("nm"));
eq("ungraded singles, with accepted offers looked up", [sent.get("categoryId"), sent.get("conditionId"), sent.get("hydrateBoa"), JSON.parse(sent.get("aspectFilter"))], ["183454", "4000", "true", { "Card Condition": "Near Mint or Better" }]);

/* -- the four prices -------------------------------------------------------- */
eq("the last two only say which sale is which", ["lp", "mp"].map((k) => new URLSearchParams(conditionParams(k))).map((x) => [x.get("hydrateBoa"), JSON.parse(x.get("aspectFilter"))["Card Condition"]]), [[null, "Lightly Played (Excellent)"], [null, "Moderately Played (Very Good)"]]);
const card = { id: 1, name: "Shining Charizard", number: "107", set: "Neo Destiny", rarity: "Shining", game: "pokemon", language: "English", q: "Shining Charizard 107 Neo Destiny" };
let id = 100;
const sale = (pence, title = "Shining Charizard 107/105 Neo Destiny Holo", over = {}) => ({ title, itemPricePence: pence, postagePence: 0, condition: "Pre-owned", itemLocation: "", _source: { itemId: String(over.id || ++id), endedAt: day(over.ago || 5).slice(0, 10), currency: "GBP" } });
const some = (...ps) => ps.map((p, i) => sale(p, undefined, { ago: 5 + i }));
const nm = some(160000, 165000, 170000, 158000), lp = some(100000, 105000, 102000), mp = some(80000, 85000, 82000, 79000), hp = some(50000, 52000, 51000), played = [...lp, ...mp, ...hp];
const fakes = [585, 999, 1295, 1715].map((p) => sale(p, "Shining Charizard 107/105 Neo Destiny Metal Gold"));
const four = (r) => ["nm", "lp", "mp", "hp"].map((k) => [Math.round((r[`${k}_pence`] || 0) / 10000), r[`${k}_used`]]);
const clean = conditionLook(card, { nm, played, lp, mp, known: 114000 });
eq("each on its own, and what is left is heavily played", four(clean), [[16, 4], [10, 3], [8, 4], [5, 3]]);
eq("and the day each last sold", [clean.nm_last, clean.hp_last], [day(5).slice(0, 10), day(5).slice(0, 10)]);
eq("four fakes at £6 to £17 change nothing", conditionLook(card, { nm: [...nm, ...fakes], played, lp, mp, known: 114000 }), clean);
eq("nor without knowing what the card sells for", conditionLook(card, { nm: [...nm, ...fakes], played, lp, mp, known: null }), clean);
const both = sale(120000, "Shining Charizard 107/105 Neo Destiny LP/NM"), two = sale(90000);
eq("a sale under two conditions is in neither", [conditionLook(card, { nm: [...nm, both], played: [...played, both], lp: [...lp, both], mp, known: 114000 }), conditionLook(card, { nm, played: [...played, two], lp: [...lp, two], mp: [...mp, two], known: 114000 })], [clean, clean]);
eq("two sales aren't a price, and are never made up from another condition's", four(conditionLook(card, { nm, played: [...lp.slice(0, 2), ...mp, ...hp], lp: lp.slice(0, 2), mp, known: 114000 })), [[16, 4], [0, 2], [8, 4], [5, 3]]);
eq("too few played ones to ask which they were", four(conditionLook(card, { nm, played: lp.slice(0, 2), known: 114000 })), [[16, 4], [0, 0], [0, 0], [0, 0]]);

/* -- what a page may say ---------------------------------------------------- */
const row = (over) => ({ nm_pence: 40000, nm_used: 5, nm_last: "2026-12-20", lp_pence: 20000, lp_used: 4, mp_pence: 15000, mp_used: 6, hp_pence: 10000, hp_used: 7, looked_at: day(3), ...over });
const bands = (over, headline = 20000) => { const b = keptBands(row(over), headline, NOW); return b && [Object.values(b.by).map((x) => x.pence / 100).join(" "), b.why]; };
eq("all four", bands(), ["400 200 150 100", {}]);
eq("a price, its sales and the last one", keptBands(row(), 20000, NOW).by["near-mint"], { pence: 40000, used: 5, last: "2026-12-20" });
eq("too few says so, and takes nothing from the one beside it", bands({ mp_pence: null, mp_used: 2 }), ["400 200 100", { "moderately-played": "few" }]);
eq("near mint can't be under the price above it", bands({}, 50000)[1], { "near-mint": "odd" });
eq("nor heavily played over it, though lightly played may be either side", [bands({}, 9000)[1], bands({}, 17000)[1]], [{ "moderately-played": "odd", "heavily-played": "odd" }, {}]);
eq("a pound or two either way is not a contradiction", bands({ nm_pence: 19500, lp_pence: 19000 })[1], {});
eq("a worse one never goes for more: the fewer sales go", [bands({ mp_pence: 21000, mp_used: 3 }, 22000)[1], bands({ lp_pence: 41000, lp_used: 9 })[1]], [{ "moderately-played": "odd" }, { "near-mint": "odd" }]);
eq("nothing kept, an old look, or one from before the four were told apart, says nothing", [keptBands(null, 1), bands({ looked_at: day(46) }), bands({ hp_used: null })], [null, null, null]);
eq("a near mint price is only set against UK slabs", gradingSides({ ukLeads: false, withSlabs: [], wide: { rec: { included: [] }, pence: 500, used: 4 } }, card, {}, {}, keptBands(row(), 20000, NOW)).raw.nm, false);
eq("no price is ever for two of them", /playedPence|played_pence|MP or HP/.test(["../apps/public/lib/use-card.js", "../apps/public/lib/card-condition.js", "../apps/public/lib/collection.js", "../apps/public/lib/market/read.js", "../apps/public/app/card/[q]/CardScreen.js"].map(read).join()), false);

const wide = "Wide price range (£55.22 - £382.99)";
eq("a spread that condition explains isn't put down to another version", [plainWarning(wide, { by: { "near-mint": {}, "heavily-played": {} } }), plainWarning(wide)], ["The sales counted run £55.22 to £382.99, and condition is a big part of that. Prices by condition are below.", "The sales counted run £55.22 to £382.99, so more than one version of the card may be in here."]);

/* -- accepted offers -------------------------------------------------------- */
const offer = (p) => sale(p), boa = (c, asked, paid, currency = "GBP") => ({ itemId: c._source.itemId, soldCurrency: "GBP", boaHydrated: true, boaOriginalPrice: asked, boaAcceptedPrice: paid, boaAcceptedCurrency: currency });
const o = [offer(12030), offer(364), offer(9447), offer(20000), offer(5000)];
const marked = markOffers(o, [boa(o[0], "120.30", "76.25"), boa(o[1], "2.77", "3.64"), boa(o[2], "94.47", "90.00", "USD"), boa(o[3], "200.00", "20.00")]);
eq("what was paid, unless it is over the asking price, in dollars or far too little", marked.map((c) => [c.itemPricePence, c._source.askedPence ?? null]), [[7625, 12030], [277, null], [9447, null], [20000, null], [5000, null]]);
eq("only a real one is kept", offerRows(marked), [{ item_id: o[0]._source.itemId, sold_on: day(5).slice(0, 10), asked_pence: 12030, pence: 7625 }]);
const plain = [sale(12030, undefined, { id: o[0]._source.itemId }), sale(12030), sale(9999, undefined, { id: o[0]._source.itemId }), sale(12030, undefined, { id: o[0]._source.itemId, ago: 9 })];
const applied = applyOffers(plain, offerRows(marked));
eq("the same sale elsewhere gets it, and no other", [applied.changed, applied.comps.map((c) => c.itemPricePence)], [1, [7625, 12030, 9999, 12030]]);
eq("twice does nothing more", applyOffers(applied.comps, offerRows(marked)).changed, 0);
eq("the workings say so", noteFor({ title: "Kyogre ex", askedPence: 12030 }), "Best offer accepted on £120.30.");

/* -- which cards, and how many ---------------------------------------------- */
const look = (n, over) => ({ id: n, q: `Card ${n}`, uk_pence: 9000, uk_used: 9, ...over }), items = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: n, released: n === 3 ? "2023-06-01" : "2004-06-01" }));
const list = dueCards({ looks: [look(1), look(2, { uk_pence: 4999 }), look(3), look(4, { uk_used: 4 }), look(5), look(6, { uk_pence: 20000 }), look(7, { q: "Card 1" })], items, kept: [{ q: "Card 5", looked_at: day(29), hp_used: 0 }, { q: "Card 1", looked_at: day(3), hp_used: 3 }], now: NOW });
eq("one from before the four were told apart is due again", dueCards({ looks: [look(1)], items, kept: [{ q: "Card 1", looked_at: day(3), hp_used: null }], now: NOW }).due.length, 1);
eq("older, £50 or more, sold here often enough, once a page", list.all.map((l) => l.id), [1, 5, 6]);
eq("never looked up comes first, and one done this month waits", list.due.map((l) => l.id), [6, 5]);
eq("never more than half of what is left, nor the day's most", [roomFor(260), roomFor(40), roomFor(0), roomFor(-9)], [Math.floor(DAY_MOST / MOST_EACH), 3, 0, 0]);
eq("450 cards get round before their prices are too old to show", Math.ceil(450 / roomFor(260)) <= GOOD_FOR_DAYS - 5 && EVERY_DAYS < GOOD_FOR_DAYS, true);
const s = (...xs) => xs.map((x) => sale(100, "", { id: x }));
eq("a filter eBay ignored is caught, and too little to tell isn't a yes", [filterWorks([overlap(s(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), s(1, 2, 3, 4, 5, 6, 7, 8, 9, 10))]), filterWorks([overlap(s(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), s(10, 11, 12, 13, 14, 15, 16, 17, 18, 19))]), filterWorks([overlap(s(1), s(2))])], ["no", "yes", "unsure"]);

/* -- before 069, and what must hold ----------------------------------------- */
const broken = { from: () => ({ select: () => ({ in: () => Object.assign(Promise.resolve({ error: { message: "no table" } }), { order: async () => ({ error: { message: "no table" } }) }) }) }) }, quiet = console.error;
console.error = () => {};
const none = [(await keptConditions(broken, ["a"])).size, (await offersFor(broken, nm)).length];
console.error = quiet;
eq("without the tables a page is what it was", none, [0, 0]);
const route = read("../apps/public/app/api/price/route.js"), job = read("./price-conditions.mjs");
eq("only our own jobs can ask by condition", /const condition = seller && Object\.hasOwn\(CONDITION_FILTERS, body\.condition\)/.test(route) && /const seller = trusted/.test(route), true);
eq("nothing is looked up before it knows it can save", job.indexOf("offer_prices?select") < job.indexOf("/api/price") && job.indexOf("process.exit(0)") < job.indexOf("/api/price"), true);
eq("nothing is saved until the filter is known to work", job.indexOf("filterWorks(looks)") > 0 && job.indexOf("filterWorks(looks)") < job.indexOf('upsert("condition_prices"'), true);
eq("what it spent is written down first", job.indexOf('call("sweep_runs"') > 0 && job.indexOf('call("sweep_runs"') < job.indexOf("filterWorks(looks)"), true);

console.log(failures ? `check-conditions: ${failures} of ${ran} FAILED` : `check-conditions: ${ran} cases pass`);
process.exit(failures ? 1 : 0);
