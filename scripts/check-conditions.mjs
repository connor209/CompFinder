/**
 * Near mint and played prices off eBay's own condition list, and what accepted
 * Best Offers really went for.
 *
 *   node scripts/check-conditions.mjs      (or: npm run check)
 */
import { readFileSync } from "node:fs";
import { APART, CONDITION_FILTERS, conditionLook, conditionParams, keptBands, overlap } from "../apps/public/lib/card-condition.js";
import { applyOffers, markOffers, offerRows } from "../apps/public/lib/offers.js";
import { keptConditions, offersFor } from "../apps/public/lib/condition-store.js";
import { DAY_MOST, dueCards, filterWorks, roomFor } from "./lib/conditions.mjs";
import { gradingSides } from "../apps/public/lib/grading.js";
import { plainWarning } from "../apps/public/lib/caveats.js";
import { noteFor } from "../apps/public/lib/sale-note.js";

let failures = 0, ran = 0;
const eq = (what, got, want) => { ran++; if (JSON.stringify(got) !== JSON.stringify(want)) { failures++; console.error(`  ${what}: wanted ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); } };
const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const NOW = Date.now(), day = (d) => new Date(NOW - d * 86400000).toISOString();

/* -- the search ------------------------------------------------------------- */
// "Lightly played" is taken without an error and filters nothing (31 Dec 2026).
eq("eBay's words, capitals and all", CONDITION_FILTERS, { nm: "Near Mint or Better", played: "Lightly Played (Excellent)|Moderately Played (Very Good)|Heavily Played (Poor)" });
const sent = new URLSearchParams(conditionParams("nm"));
eq("ungraded singles, with accepted offers looked up", [sent.get("categoryId"), sent.get("conditionId"), sent.get("hydrateBoa"), JSON.parse(sent.get("aspectFilter"))], ["183454", "4000", "true", { "Card Condition": "Near Mint or Better" }]);

/* -- the two prices --------------------------------------------------------- */
const card = { id: 1, name: "Shining Charizard", number: "107", set: "Neo Destiny", rarity: "Shining", game: "pokemon", language: "English", q: "Shining Charizard 107 Neo Destiny" };
let id = 100;
const sale = (pence, title = "Shining Charizard 107/105 Neo Destiny Holo", over = {}) => ({ title, itemPricePence: pence, postagePence: 0, condition: "Pre-owned", itemLocation: "", _source: { itemId: String(over.id || ++id), endedAt: day(over.ago || 5).slice(0, 10), currency: "GBP" } });
const nm = [160000, 165000, 170000, 158000].map((p) => sale(p)), played = [80000, 85000, 82000, 79000].map((p) => sale(p));
const fakes = [585, 999, 1295, 1715].map((p) => sale(p, "Shining Charizard 107/105 Neo Destiny Metal Gold"));
const clean = conditionLook(card, { nm, played, known: 114000 });
eq("both prices, and how many sales", [clean.nm_pence > 155000 && clean.nm_pence < 172000, clean.nm_used, clean.played_pence > 78000 && clean.played_pence < 86000, clean.played_used], [true, 4, true, 4]);
eq("four fakes at £6 to £17 change nothing", conditionLook(card, { nm: [...nm, ...fakes], played, known: 114000 }), clean);
eq("nor without knowing what the card sells for", conditionLook(card, { nm: [...nm, ...fakes], played, known: null }), clean);
const both = sale(120000, "Shining Charizard 107/105 Neo Destiny LP/NM");
eq("a sale under both conditions is in neither", conditionLook(card, { nm: [...nm, both], played: [...played, both], known: 114000 }), clean);
eq("two sales aren't a price", [conditionLook(card, { nm: nm.slice(0, 2), played, known: 114000 }).nm_pence, conditionLook(card, { nm, played: [], known: 114000 }).played_pence], [null, null]);

/* -- what a page may say ---------------------------------------------------- */
const row = (over) => ({ nm_pence: 40000, nm_used: 5, played_pence: 10000, played_used: 7, looked_at: day(3), ...over });
const bands = (over, headline = 20000) => { const b = keptBands(row(over), headline, NOW); return b && (b.close ? "close" : [b.nmPence, b.playedPence]); };
eq("both", bands(), [40000, 10000]);
eq("one side alone", [bands({ nm_pence: null }), bands({ played_pence: null })], [[null, 10000], [40000, null]]);
eq("near mint under the price above it, or played over it, says nothing", [bands({}, 50000), bands({}, 9000), bands({ nm_pence: null }, 9000), bands({ played_pence: null }, 40000)], [null, null, null, null]);
eq("nearly the same is one price, and so is the wrong way round", [bands({ nm_pence: 10000 * APART - 1 }), bands({ nm_pence: 9000 })], ["close", "close"]);
eq("nothing kept, or an old look, says nothing", [keptBands(null, 1), bands({ looked_at: day(46) }), bands({ nm_pence: null, played_pence: null })], [null, null, null]);
eq("a near mint price is only set against UK slabs", gradingSides({ ukLeads: false, withSlabs: [], wide: { rec: { included: [] }, pence: 500, used: 4 } }, card, {}, {}, { nmPence: 40000, nmCount: 5 }).raw.nm, false);

const wide = "Wide price range (£55.22 - £382.99)";
eq("a spread that condition explains isn't put down to another version", [plainWarning(wide, { nmPence: 2, playedPence: 1 }), plainWarning(wide)], ["The sales counted run £55.22 to £382.99, and condition is a big part of that. Near mint and played prices are below.", "The sales counted run £55.22 to £382.99, so more than one version of the card may be in here."]);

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
const list = dueCards({ looks: [look(1), look(2, { uk_pence: 4999 }), look(3), look(4, { uk_used: 4 }), look(5), look(6, { uk_pence: 20000 }), look(7, { q: "Card 1" })], items, kept: [{ q: "Card 5", looked_at: day(29) }, { q: "Card 1", looked_at: day(3) }], now: NOW });
eq("older, £50 or more, sold here often enough, once a page", list.all.map((l) => l.id), [1, 5, 6]);
eq("never looked up comes first, and one done this month waits", list.due.map((l) => l.id), [6, 5]);
eq("never more than half of what is left, nor the day's most", [roomFor(260), roomFor(40), roomFor(0), roomFor(-9)], [DAY_MOST / 4, 5, 0, 0]);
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
eq("nothing is saved until the filter is known to work", job.indexOf("filterWorks(shared)") < job.indexOf('upsert("condition_prices"'), true);
eq("what it spent is written down first", job.indexOf('call("sweep_runs"') > 0 && job.indexOf('call("sweep_runs"') < job.indexOf("filterWorks(shared)"), true);

console.log(failures ? `check-conditions: ${failures} of ${ran} FAILED` : `check-conditions: ${ran} cases pass`);
process.exit(failures ? 1 : 0);
