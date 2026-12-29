/**
 * Every card in a set, on eBay UK sold prices, with as few searches as it takes.
 *
 *   node scripts/sweep-set.mjs --set "Prismatic Evolutions" --dry-run          # the searches, nothing looked up
 *   node scripts/sweep-set.mjs --set "Prismatic Evolutions" --limit 60 --gaps 10
 *   node scripts/sweep-set.mjs --set "Prismatic Evolutions" --limit 60 --save  # and keep the prices (migration 067)
 *
 * A dozen cards a search, one lookup each, by kind of card: the valuable ones,
 * ordinary copies, reverse holos, ball patterns, then one at a time for a card
 * still short of a price (scripts/lib/bulk-sold.mjs has the reasons). It prints
 * how many came out with a price and how they compare with the ones we keep.
 *
 * No page reads what it keeps yet. Actions: "Sweep a set with shared searches".
 */
import { writeFileSync } from "node:fs";
import { cardFromRow, queryForCard } from "../apps/public/lib/card-query.js";
import { MIN_UK_SALES, priceCard } from "../apps/public/lib/price.js";
import { setTotal } from "../apps/public/lib/set-totals.js";
import { DEFAULT_SOLD_WINDOW } from "../apps/public/lib/windows.js";
import { auditHeaders } from "./lib/audit-headers.mjs";
import { cardsOf, gapsIn, isLow, passesFor, salesOf } from "./lib/bulk-sold.mjs";
import { chunks, makeRest, pool } from "./lib/rest.mjs";
import { lookups } from "./lib/usage.mjs";

const args = process.argv.slice(2), argOf = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const set = argOf("--set") || "Prismatic Evolutions", limit = Number(argOf("--limit") || 60), gaps = Number(argOf("--gaps") || 0), dry = args.includes("--dry-run"), save = args.includes("--save"), KEEP_FREE = 500;
const stop = (why) => { console.error(`::error::${why}`); process.exit(1); };
const pounds = (p) => `£${(p / 100).toFixed(2)}`, wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (!Number.isInteger(limit) || limit < 1 || limit > 120) stop("--limit wants a whole number up to 120.");
if (!Number.isInteger(gaps) || gaps < 0 || gaps > 60) stop("--gaps wants a whole number up to 60.");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) stop("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
const BASE = (process.env.PUBLIC_SITE_URL || "https://comp-finder-public.vercel.app").replace(/\/$/, ""), total = setTotal(set);
if (!total) stop(`We don't hold how many cards are in ${set} (apps/public/lib/set-totals.js).`);

const { call, upsert } = makeRest(url, key);
// Asked before anything is spent: a price we can't keep is a lookup wasted.
if (save && !dry) try { await call("swept_prices?select=card_id&limit=1"); await call("swept_sales?select=card_id&limit=1"); } catch (err) { stop(err.missing ? "Run supabase/migrations/067_swept_prices.sql first. Nothing was looked up." : err.message); }
const rows = cardsOf(await call(`card_catalog?select=cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game&game=eq.pokemon&expansion=eq.${encodeURIComponent(set)}&order=cardmarket_id&limit=1000`));
if (!rows.length) stop(`No cards called ${set} in the catalogue.`);
const held = new Map(), guide = new Map();
for (const ids of chunks(rows.map((r) => r.cardmarket_id), 150)) {
  for (const r of await call(`sold_cards?select=id,pence,uk_used,sales_week,looked_at&id=in.(${ids.join(",")})`)) held.set(Number(r.id), r);
  for (const r of await call(`post_items?select=id,pence&id=in.(${ids.join(",")})`)) guide.set(Number(r.id), r.pence);
}

const { passes, tracked } = passesFor(set, rows, { held }), planned = passes.flatMap((p) => p.searches.map((s) => ({ ...s, pass: p.name }))), searches = planned.slice(0, limit);
console.log(`${set}: ${rows.length} cards, ${rows.filter(isLow).length} of them commons, uncommons and rares · ${planned.length} searches${searches.length < planned.length ? `, doing ${searches.length}` : ""}, then up to ${gaps} one at a time`);
for (const p of passes) console.log(`  ${p.name.padEnd(24)}${String(p.searches.length).padStart(3)} searches`);
if (tracked.length) console.log(`  left to the daily tracker, which has them this week: ${tracked.map((c) => `${c.name} ${c.collector_number}`).join(", ")}`);
if (dry) { searches.forEach((s) => console.log(`  ${s.query}`)); console.log("dry run: nothing looked up."); process.exit(0); }

const left = await lookups(BASE);
if (Number.isFinite(left?.usage?.left) && left.usage.left < searches.length + gaps + KEEP_FREE) stop(`Only ${left.usage.left} lookups left this month, so this waits.`);

// 40 searches a minute at most, so visitors and the app still get theirs of the 60.
let nextStart = 0, failed = 0, inARow = 0, spent = 0;
const turn = () => { const at = Math.max(Date.now(), nextStart); nextStart = at + 1500; return wait(at - Date.now()); };
async function look(s) {
  if (inARow >= 4) return null;
  await turn();
  try {
    const res = await fetch(`${BASE}/api/price`, { method: "POST", headers: auditHeaders(), body: JSON.stringify({ query: s.query, sold: true, soldAfterDays: DEFAULT_SOLD_WINDOW, ukOnly: true }), signal: AbortSignal.timeout(60000) });
    const json = await res.json().catch(() => ({}));
    if (!json.ok) throw new Error(`HTTP ${res.status} ${json.error || ""}`);
    if (json.ukOnly !== true) stop("The site didn't search UK sellers alone. Has that change gone live?");
    inARow = 0; if (!json.cached) spent++;
    return json;
  } catch (err) { inARow++; console.log(`  ✗ ${s.query}: ${err.message}`); return null; }
}

// Every sale found goes in one pot, whichever pass found it: the title says whose it is.
const pot = [], answered = new Set(), again = [], stats = new Map();
const cardOf = new Map(rows.map((r) => { const c = cardFromRow(r); c.q = queryForCard(c); return [r.cardmarket_id, c]; }));
const take = (s, json) => {
  pot.push(...json.comps); s.cards.forEach((c) => answered.add(`${s.kind}|${c.cardmarket_id}`));
  // What the page held of the thing it was asked for.
  const mine = s.cards.reduce((n, c) => n + (salesOf(cardOf.get(c.cardmarket_id), total, json.comps)[s.kind]?.length || 0), 0);
  const t = stats.get(s.pass) || { searches: 0, sales: 0, mine: 0, cut: 0 };
  t.searches++; t.sales += json.comps.length; t.mine += mine; t.cut += json.hasNextPage ? 1 : 0; stats.set(s.pass, t);
  console.log(`  ${String(mine).padStart(4)} of ${String(json.comps.length).padStart(3)} UK sales${json.hasNextPage ? ", more to come" : ""}${json.cached ? " (kept)" : ""}  ${s.query}`);
};
await pool(searches, 3, async (s) => { const json = await look(s); if (json) take(s, json); else again.push(s); });
if (again.length === searches.length || inARow >= 4) stop("The searches are failing, so it stopped.");
// eBay's search drops about 1 in 10 of these. Once more each.
for (const s of again) { const json = await look(s); if (json) take(s, json); else failed++; }

const priceAll = () => new Map(rows.map((r) => {
  const card = cardOf.get(r.cardmarket_id);
  return [r.cardmarket_id, Object.fromEntries(Object.entries(salesOf(card, total, pot)).map(([kind, list]) => { const p = priceCard(card, list); return [kind, { pence: p.pence, used: p.pence == null ? 0 : p.used, included: p.rec?.included || [] }]; }))];
}));
let prices = priceAll();
const short = () => gapsIn(rows, { used: new Map([...prices].map(([id, p]) => [id, p.plain?.used || 0])), guide, tracked, least: MIN_UK_SALES });
const before = short(), one = before.slice(0, gaps).map((c) => ({ kind: "plain", pass: "one at a time", cards: [c], query: cardOf.get(c.cardmarket_id).q }));
await pool(one, 3, async (s) => { const json = await look(s); if (json) take(s, json); else failed++; });
if (one.length) prices = priceAll();

/* -- what came out ----------------------------------------------------------- */
const line = (a, ...b) => console.log(`  ${a.padEnd(30)}${b.map((x) => String(x).padStart(12)).join("")}`);
console.log(`\n${spent} lookups spent · ${failed} searches never answered`);
line("", "searches", "UK sales", "asked for", "page full");
for (const [name, t] of stats) line(name, t.searches, t.sales, `${t.mine} (${Math.round((t.mine / Math.max(1, t.sales)) * 100)}%)`, t.cut);
const KINDS = [["plain", "valuable cards", (r) => !isLow(r)], ["plain", "ordinary copies", isLow], ["reverse", "reverse holos", isLow], ["pokeball", "Poke Ball patterns", isLow], ["masterball", "Master Ball patterns", isLow]];
console.log(""); line("", "searched", "3+ sales", `${MIN_UK_SALES}+ sales`);
for (const [kind, name, of] of KINDS) {
  const xs = rows.filter((r) => of(r) && answered.has(`${kind}|${r.cardmarket_id}`)), n = (k) => xs.filter((r) => (prices.get(r.cardmarket_id)[kind]?.used || 0) >= k).length;
  if (xs.length) line(name, xs.length, n(3), `${n(MIN_UK_SALES)} (${Math.round((n(MIN_UK_SALES) / xs.length) * 100)}%)`);
}
const out = rows.map((r) => ({ id: r.cardmarket_id, number: r.collector_number, name: r.name, rarity: r.rarity, prices: prices.get(r.cardmarket_id), kept: held.get(Number(r.cardmarket_id))?.pence ?? null, guide: guide.get(Number(r.cardmarket_id)) ?? null }));
const beside = out.filter((o) => o.kept && (o.prices.plain?.used || 0) >= MIN_UK_SALES).map((o) => ({ ...o, r: o.prices.plain.pence / o.kept })).sort((a, b) => a.r - b.r);
if (beside.length) {
  const near = (x) => beside.filter((o) => Math.abs(o.r - 1) <= x).length;
  console.log(`\nagainst the ${beside.length} prices already kept: middle ${beside[beside.length >> 1].r.toFixed(2)}x, ${near(0.1)} within 10%, ${near(0.2)} within 20%`);
  beside.filter((o) => Math.abs(o.r - 1) > 0.1).forEach((o) => console.log(`  ${o.number} ${o.name.padEnd(28)} ${pounds(o.prices.plain.pence)} on ${o.prices.plain.used}, kept ${pounds(o.kept)}`));
}
console.log(`\nevery card: ordinary | reverse | Poke Ball | Master Ball, each a price and how many sales`);
for (const o of out) console.log(`  ${o.number} ${o.name.slice(0, 27).padEnd(28)}${["plain", "reverse", "pokeball", "masterball"].map((k) => (o.prices[k] ? `${o.prices[k].pence == null ? "-" : pounds(o.prices[k].pence)} (${o.prices[k].used})` : "").padEnd(16)).join("")}`);
const still = short();
if (still.length) console.log(`\nworth £1 or more and still under ${MIN_UK_SALES} sales: ${still.length}${still.length ? `, such as ${still.slice(0, 12).map((c) => `${c.name} ${c.collector_number}`).join(", ")}` : ""}`);
if (argOf("--out")) writeFileSync(argOf("--out"), JSON.stringify({ set, at: new Date().toISOString(), spent, cards: out.map((o) => ({ ...o, prices: Object.fromEntries(Object.entries(o.prices).map(([k, p]) => [k, { pence: p.pence, used: p.used }])) })) }, null, 1));

if (save) {
  const now = new Date().toISOString(), sales = new Map(), keep = [];
  for (const [id, by] of prices) for (const [printing, p] of Object.entries(by)) {
    for (const c of p.included) {
      const item = String(c._source?.itemId ?? ""), day = String(c._source?.endedAt || "").slice(0, 10);
      if (/^\d+$/.test(item) && /^\d{4}-\d\d-\d\d$/.test(day) && c.totalPence > 0) sales.set([id, printing, item, day].join(), { card_id: id, printing, item_id: item, sold_on: day, pence: Math.round(c.totalPence) });
    }
    if (p.pence != null) keep.push({ card_id: id, printing, pence: p.pence, used: p.used, looked_at: now });
  }
  for (const part of chunks([...sales.values()], 500)) await upsert("swept_sales", part, "card_id,printing,item_id,sold_on");
  for (const part of chunks(keep, 500)) await upsert("swept_prices", part, "card_id,printing");
  console.log(`\nkept ${keep.length} prices and ${sales.size} sales`);
}
