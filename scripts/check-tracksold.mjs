/**
 * The sold tracker: which cards it spends a request on, and what it keeps.
 *
 *   node scripts/check-tracksold.mjs      (or: npm run check)
 */
import { readFileSync } from "node:fs";
import { BUSY, DAILY_LIMIT, catchUp, chooseCards, dueCards, leftToday, readLook, searchedSince, toRework, tooManyLost, trackedCards, wholeSets } from "./lib/track-sold.mjs";
import { filesBehind, fingerprint } from "./lib/fingerprint.mjs";
import { cleanBuild, costOf, eraOf, hasLook, inBuild, progressOf, rankCards } from "../apps/public/lib/studio/builds.js";
import { priceCard } from "../apps/public/lib/price.js";

let failures = 0, ran = 0;
const eq = (what, got, want) => { ran++; if (JSON.stringify(got) !== JSON.stringify(want)) { failures++; console.error(`  ${what}: wanted ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); } };
const NOW = new Date("2026-12-28T06:40:00Z"), DAY = 86400000, ago = (d) => new Date(NOW - d * DAY).toISOString();

/* -- which cards ----------------------------------------------------------- */
const item = (id, set_slug, pence, over = {}) => ({ id, q: `Card ${id}`, set_slug, pence, ...over });
eq("the dearest of each set, nothing under £5, nothing with no search", chooseCards([item(1, "a", 900), item(2, "a", 5000), item(3, "a", 700), item(4, "b", 499), item(5, "b", 500), item(6, "b", 9000, { q: null })], { perSet: 2 }).map((c) => c.id), [2, 1, 5]);

const cards = Array.from({ length: 5 }, (_, i) => item(i + 1, "a", 1000 - i));
const st = (o) => new Map(Object.entries(o).map(([id, [d, w]]) => [Number(id), { looked_at: ago(d), sales_week: w }]));
eq("a fast seller is due daily, the rest weekly, a new one now", dueCards(cards, st({ 1: [1, 1], 2: [1, 40], 3: [7, 1], 4: [2, 0] }), { now: +NOW, busy: 1 }).today.map((c) => c.id), [2, 5, 3]);
eq("a job that starts early still counts as the next day", dueCards(cards, st({ 1: [0.97, 9], 2: [6.97, 1], 3: [0.2, 8], 4: [1, 1], 5: [1, 1] }), { now: +NOW, busy: 2 }).today.map((c) => c.id), [1, 2]);
eq("nobody sells fast before the first look", dueCards(cards, new Map(), { now: +NOW }).fast, 0);
eq("pressing Run again doesn't spend the day twice", [leftToday(st({ 1: [0.1, 1], 2: [0.2, 1], 3: [1, 1] }), 10, +NOW), leftToday(st({ 1: [0.1, 1], 2: [0.1, 1] }), 1, +NOW)], [8, 0]);

/* -- kept prices worked out again ------------------------------------------- */
{
  const looks = [{ id: 660224, q: "Charizard 4 Base Set", looked_at: ago(1) }, { id: 7, q: "Seven", looked_at: ago(1) }, { id: 8, q: "Tried only", looked_at: null }];
  const items = [{ id: 273699, q: "Charizard 4 Base Set" }, { id: 7, q: "Seven" }, { id: 8, q: "Tried only" }, { id: 9, q: "Never looked up" }];
  eq("a card whose search is held under another product gets its price", toRework(looks, items).ids, [273699]);
  eq("and a changed rule means every kept price", toRework(looks, items, { everything: true }).ids, [660224, 7, 273699]);
  const at = (d) => new Date(Date.parse(ago(0)) - d * DAY).toISOString(), known = new Map([[7, "k7"], [8, "k8"], [9, "k9"], [10, "k10"], [660224, "k4"]]);
  eq("a visitor's search is kept when it is newer than ours or we have none, and never an older one",
    searchedSince(looks, known, new Map([["k7", at(0.2)], ["k8", at(3)], ["k9", at(20)], ["k4", at(5)]])), [7, 8, 9]);
  eq("and then the tracker counts it as done", dueCards([item(7, "a", 900)], new Map([[7, { looked_at: at(0.2), sales_week: 0 }]]), { now: +NOW }).today, []);
  eq("losing a lot at once is a fault", [tooManyLost(2900, 291), tooManyLost(2900, 100), tooManyLost(5, 5)], [true, false, false]);
  const behind = filesBehind(["apps/public/lib/price.js"]);
  eq("a rule in any of these counts as a change", ["reprints", "slabs", "strays", "set-totals", "tokens", "settings", "upcoming"].every((f) => behind.includes(`apps/public/lib/${f}.js`)) && behind.includes("packages/core/pricing.js"), true);
  eq("the same code gives the same mark", fingerprint(["apps/public/lib/price.js"]) === fingerprint(["apps/public/lib/price.js"]), true);
  const job = readFileSync(new URL("./rework-sold.mjs", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  eq("it spends no lookup", /api\/price|fetch\(|auditHeaders/.test(job), false);
}

/* -- the budget, over two real months of days -------------------------------- */
{
  const many = Array.from({ length: 1200 }, (_, i) => item(i + 1, `s${i % 90}`, 100000 - i)), state = new Map();
  const spent = []; let worst = 0;
  for (let d = 0; d < 62; d++) {
    const now = +NOW + d * DAY, { today } = dueCards(many, state, { now });
    today.forEach((c) => state.set(c.id, { looked_at: new Date(now).toISOString(), sales_week: 1201 - c.id }));
    spent.push(today.length);
    if (d > 14) worst = Math.max(worst, ...many.map((c) => (now - new Date(state.get(c.id).looked_at)) / DAY));
  }
  eq("never over the day's limit", Math.max(...spent) <= DAILY_LIMIT, true);
  eq("a 31-day month leaves 1,900 of the 10,000", DAILY_LIMIT * 31 <= 8100, true);
  eq("everything is looked up at least every eight days", worst <= 8, true);
  eq("the busy ones really are daily", many.slice(0, BUSY).every((c) => (+NOW + 61 * DAY - new Date(state.get(c.id).looked_at)) < DAY), true);
}

/* -- price builds ------------------------------------------------------------ */
{
  const build = (over = {}) => ({ id: "b", name: "x", eras: ["sv", "mega"], sets: [], min_pence: 500, repeat: "weekly", paused: false, created_at: ago(0), ...over });
  const c = (id, released, pence, set_slug = "a") => item(id, set_slug, pence, { released });
  eq("which era a set is in", ["2025-09-26", "2025-09-24", "2023-03-31", "2023-01-20", "1999-01-09", null].map(eraOf), ["mega", "sv", "sv", "swsh", "wotc", null]);
  eq("a set released next year joins the Mega build by itself", inBuild(build(), c(1, "2027-02-01", 900)), true);
  eq("not under the price, not another era, unless its set was picked", [inBuild(build(), c(1, "2024-01-01", 499)), inBuild(build(), c(1, "2021-01-01", 900)), inBuild(build({ sets: ["evs"] }), c(1, "2021-01-01", 900, "evs"))], [false, false, true]);

  const deep = Array.from({ length: 30 }, (_, i) => c(i + 1, "2024-01-01", 2000 - i));
  eq("a build adds the cards past the top 20", [trackedCards(deep).length, trackedCards(deep, [build()]).length, trackedCards(deep, [build({ paused: true })]).length], [20, 30, 20]);
  const b = build({ repeat: "once" }), three = [c(1, "2024-01-01", 900), c(2, "2024-01-01", 800), c(3, "2021-01-01", 5000)];
  eq("a build goes before the dearer card nobody asked for", dueCards(three, new Map(), { now: +NOW, builds: [b] }).today.map((x) => x.id), [1, 2, 3]);
  eq("a one-off takes last week's look, not last month's", [hasLook(b, ago(6), +NOW), hasLook(b, ago(8), +NOW)], [true, false]);
  const old = new Map([[1, { looked_at: ago(1) }], [2, { looked_at: null, tried_at: ago(1) }]]);
  eq("a card that didn't answer yesterday waits", dueCards(three.slice(0, 2), old, { now: +NOW, builds: [b] }).today, []);
  eq("and is tried again after three days", dueCards(three.slice(0, 2), new Map([[1, { looked_at: ago(1) }], [2, { looked_at: null, tried_at: ago(3) }]]), { now: +NOW, builds: [b] }).today.map((x) => x.id), [2]);
  eq("how far it has got", progressOf(b, three, new Map([[1, { looked_at: ago(1), pence: 900 }], [2, { looked_at: null, tried_at: ago(1), pence: null }]]), +NOW), { cards: 2, done: 1, priced: 1, failed: 1 });
  eq("the cost it shows", [costOf(917, "weekly"), costOf(917, "once").month], [{ pass: 917, month: 3930, days: 6 }, null]);

  const sets = [{ slug: "evs", name: "Evolving Skies" }];
  eq("nothing chosen is no build, and made-up things aren't kept", [cleanBuild({ eras: ["zz"], sets: ["nope"] }, sets), cleanBuild({ eras: ["mega"], sets: ["evs", "nope"], min_pence: 3, repeat: "hourly", paused: true, id: "x" }, sets)], [null, { name: "Mega Evolution and Evolving Skies", eras: ["mega"], sets: ["evs"], min_pence: 500, repeat: "weekly" }]);

  // The dearest few of every set.
  const top = build({ id: "t", eras: ["all"], per_set: 2, repeat: "once" }), sets2 = rankCards([c(1, "2024-01-01", 900), c(2, "2024-01-01", 800), c(3, "2024-01-01", 700), c(4, null, 600, "old"), c(5, "2021-01-01", 400, "cheap")]);
  eq("the two dearest of every set, an undated one too, none under the price", sets2.filter((x) => inBuild(top, x)).map((x) => x.id), [1, 2, 4]);
  eq("every set, the 20 dearest", cleanBuild({ eras: ["all", "sv"], sets: ["evs"], per_set: 20, repeat: "once" }, sets), { name: "Top 20: Every set", eras: ["all"], sets: [], min_pence: 500, repeat: "once", per_set: 20 });
  eq("a made-up number of cards takes them all", "per_set" in cleanBuild({ eras: ["sv"], per_set: 7 }, sets), false);
  const pair = rankCards([...Array.from({ length: 9 }, (_, i) => c(i + 1, "2021-01-01", 9000 - i, `o${i}`)), ...Array.from({ length: 9 }, (_, i) => c(i + 11, "2024-01-01", 700 - i, `n${i % 2}`))]);
  eq("builds take turns, so a big one can't hold up a weekly one", dueCards(pair, new Map(), { now: +NOW, limit: 6, builds: [build(), { ...top, id: "t2" }] }).today.map((x) => x.id), [11, 1, 12, 2, 13, 3]);

  eq("a catch-up is one-off builds only, skips what is done, and stops at its number", [
    catchUp(pair, new Map([[1, { looked_at: ago(1), sales_week: 99 }]]), { now: +NOW, limit: 3, builds: [build(), top] }).today.map((x) => x.id),
    catchUp(pair, new Map(), { now: +NOW, limit: 9, builds: [build()] }).today], [[2, 3, 4], []]);

  // Whole sets: "x" needs 1 of 3, "y" needs 3 of 3, "z" needs 1 and it failed today.
  const kept = rankCards([c(1, "2021-01-01", 900, "x"), c(2, "2021-01-01", 800, "x"), c(3, "2021-01-01", 700, "x"), c(4, "2021-01-01", 5000, "y"), c(5, "2021-01-01", 900, "y"), c(6, "2021-01-01", 800, "y"), c(7, "2021-01-01", 600, "z"), c(8, "2021-01-01", 600, "done")]);
  const deepTop = { ...top, per_set: 20 }, seen = new Map([[1, { looked_at: ago(1) }], [2, { looked_at: ago(1) }], [7, { looked_at: null, tried_at: ago(0) }], [8, { looked_at: ago(1) }]]);
  const go = (limit) => { const r = wholeSets(kept, seen, { now: +NOW, limit, builds: [build(), deepTop] }); return [r.today.map((x) => x.id), r.sets.map((x) => x.slug), r.already.map((x) => x.slug), r.all]; };
  eq("whole sets, most money per lookup first, and a card that failed is tried again", go(9), [[3, 4, 5, 6, 7], ["x", "y", "z"], ["done"], 4]);
  eq("never half a set: one that doesn't fit makes way for one that does", go(3), [[3, 7], ["x", "z"], ["done"], 4]);

  // The first build, among as many other cards as the live site has.
  const all = [...Array.from({ length: 917 }, (_, i) => c(i + 1, "2024-01-01", 3000 - i, `n${i % 34}`)), ...Array.from({ length: 3400 }, (_, i) => c(i + 5000, "2005-01-01", 90000 - i, `o${i % 170}`))];
  const cards2 = trackedCards(all, [build()]), state = new Map(); let most = 0, late = 0, first = null;
  for (let d = 0; d < 62; d++) {
    const now = +NOW + d * DAY, { today } = dueCards(cards2, state, { now, builds: [build()] });
    today.forEach((x) => state.set(x.id, { looked_at: new Date(now).toISOString(), sales_week: x.id % 97 }));
    most = Math.max(most, today.length);
    const waits = all.slice(0, 917).map((x) => { const s = state.get(x.id); return s ? (now - new Date(s.looked_at)) / DAY : Infinity; });
    if (first == null && Math.max(...waits) < Infinity) first = d + 1;
    if (d > 10) late = Math.max(late, ...waits);
  }
  eq("the first build gets round in under a week, then stays weekly, inside the allowance", [first <= 6, late <= 8, most <= DAILY_LIMIT], [true, true, true]);
  eq("and older cards still get what is left", [...state.keys()].filter((id) => id >= 5000).length > 500, true);
}

/* -- what is kept ------------------------------------------------------------ */
{
  const card = { id: 7, name: "Umbreon VMAX", number: "215/203", set: "Evolving Skies", code: "EVS", rarity: "Secret Rare", game: "pokemon", language: "English" };
  let n = 100;
  const sale = (d, pounds, over = {}) => ({ title: "Umbreon VMAX 215/203 Evolving Skies Pokemon Card", itemPricePence: pounds * 100, postagePence: 0, condition: "", itemLocation: null, ...over, _source: { itemId: String(over.itemId || ++n), endedAt: ago(d) } });
  const comps = [sale(1, 800), sale(2, 820), sale(3, 810), sale(4, 790), sale(5, 805), sale(6, 815), sale(7, 990, { itemLocation: "from Japan", itemId: 800 }),
    sale(2, 2500, { title: "Umbreon VMAX 215/203 Evolving Skies PSA 10", itemId: 900 }),
    sale(3, 5, { title: "Umbreon VMAX 215/203 Evolving Skies proxy card", itemId: 901 })];
  const look = readLook(card, { comps, hasNextPage: false }, NOW), page = priceCard({ ...card, q: look.row.q }, comps);
  eq("the price kept is the card page's own", [look.row.pence, look.row.used], [page.pence, page.used]);
  eq("it is searched as the card page searches it", look.row.q, "Umbreon VMAX 215/203 Evolving Skies");
  eq("one row a counted sale, on the day it sold, overseas ones too", [look.sales.length, look.sales[0].sold_on, look.sales[0].pence], [7, "2026-12-27", 80000]);
  eq("a UK seller's sale is marked as one, and an overseas one isn't", look.sales.filter((s) => !s.uk).map((s) => s.item_id), ["800"]);
  eq("so the price is the UK's", [look.row.pence === look.row.uk_pence, look.row.uk_used], [true, 6]);
  eq("a slab and a proxy are not in the history, and go if they ever were", look.dropped.sort(), ["900", "901"]);
  eq("a PSA 10 is kept apart from the raw price", [look.row.psa10_pence, look.row.psa10_used], [250000, 1]);
  eq("only what we meant to keep", Object.keys(look.sales[0]), ["card_id", "item_id", "sold_on", "pence", "uk"]);
  const full = readLook(card, { comps, hasNextPage: true }, NOW);
  eq("a full page is measured over the days it reaches, not ninety", full.row.sales_week > 5 * look.row.sales_week, true);
  const none = readLook(card, { comps: [], hasNextPage: false }, NOW);
  eq("a card with no sales is kept as looked up, with no price", [none.row.pence, none.row.used, none.sales, none.dropped], [null, 0, [], []]);
}

/* -- the job ----------------------------------------------------------------- */
{
  const job = readFileSync(new URL("./track-sold.mjs", import.meta.url), "utf8");
  eq("it checks it can keep a look before it spends one", job.indexOf('call("sold_sales') > 0 && job.indexOf('call("sold_sales') < job.indexOf("await ask("), true);
  eq("it only goes through the site's own route", /soldcomps\.|SOLDCOMPS_API_KEY/i.test(job), false);
  const route = readFileSync(new URL("../apps/public/app/api/price/route.js", import.meta.url), "utf8");
  eq("a daily look gets today's sales, not yesterday's kept answer", [/daily: true/.test(job), /trusted && sold && body\.daily === true/.test(route)], [true, true]);
}
console.log(failures ? `✗ ${failures} of ${ran} sold tracker checks failed` : `✓ ${ran} sold tracker checks`);
process.exit(failures ? 1 : 0);
