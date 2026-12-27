/**
 * The sold tracker: which cards it spends a request on, and what it keeps.
 *
 *   node scripts/check-tracksold.mjs      (or: npm run check)
 */
import { readFileSync } from "node:fs";
import { BUSY, DAILY_LIMIT, chooseCards, dueCards, leftToday, readLook } from "./lib/track-sold.mjs";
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
