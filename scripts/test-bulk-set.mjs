/**
 * Can a whole set be priced on UK sales with a few shared searches?
 *
 *   node scripts/test-bulk-set.mjs --set "Ascended Heroes" --dry-run   # the searches, nothing looked up
 *   node scripts/test-bulk-set.mjs --set "Ascended Heroes" --limit 25  # one lookup a search
 *
 * A TEST. It keeps no price and changes no page: it prints how many cards came
 * out with a price, and how those compare with the prices the tracker already
 * holds. The searches go through /api/price, which keeps them in its cache under
 * a key no page reads. Actions: "Test shared searches for a set".
 */
import { writeFileSync } from "node:fs";
import { cardFromRow, queryForCard } from "../apps/public/lib/card-query.js";
import { MIN_UK_SALES, priceCard } from "../apps/public/lib/price.js";
import { setTotal } from "../apps/public/lib/set-totals.js";
import { DEFAULT_SOLD_WINDOW } from "../apps/public/lib/windows.js";
import { auditHeaders } from "./lib/audit-headers.mjs";
import { cardsOf, salesOf, searchesFor } from "./lib/bulk-sold.mjs";
import { chunks, makeRest } from "./lib/rest.mjs";
import { lookups } from "./lib/usage.mjs";

const args = process.argv.slice(2), argOf = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const set = argOf("--set") || "Ascended Heroes", limit = Number(argOf("--limit") || 25), dry = args.includes("--dry-run"), KEEP_FREE = 500;
const stop = (why) => { console.error(`::error::${why}`); process.exit(1); };
if (!Number.isInteger(limit) || limit < 1 || limit > 60) stop("--limit wants a whole number up to 60.");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) stop("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
const BASE = (process.env.PUBLIC_SITE_URL || "https://comp-finder-public.vercel.app").replace(/\/$/, ""), total = setTotal(set);
if (!total) stop(`We don't hold how many cards are in ${set} (apps/public/lib/set-totals.js).`);

const { call } = makeRest(url, key);
const rows = cardsOf(await call(`card_catalog?select=cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game&game=eq.pokemon&expansion=eq.${encodeURIComponent(set)}&order=cardmarket_id&limit=1000`));
const all = searchesFor(set, rows), searches = all.slice(0, limit);
console.log(`${set}: ${rows.length} cards, ${all.length} searches${searches.length < all.length ? `, doing ${searches.length}` : ""}`);
if (dry) { searches.forEach((s) => console.log(`  ${s.query}`)); console.log("dry run: nothing looked up."); process.exit(0); }

const left = await lookups(BASE);
if (Number.isFinite(left?.usage?.left) && left.usage.left < searches.length + KEEP_FREE) stop(`Only ${left.usage.left} lookups left this month, so this test waits.`);

const sales = [], who = { uk: 0, unsaid: 0, abroad: 0 };
let cut = 0, failed = 0, asked = [];
for (const s of searches) {
  let json = {};
  try {
    const res = await fetch(`${BASE}/api/price`, { method: "POST", headers: auditHeaders(), body: JSON.stringify({ query: s.query, sold: true, soldAfterDays: DEFAULT_SOLD_WINDOW, ukOnly: true }), signal: AbortSignal.timeout(60000) });
    json = await res.json();
    if (!json.ok) throw new Error(`HTTP ${res.status} ${json.error || ""}`);
  } catch (err) { console.log(`  ✗ ${s.query}: ${err.message}`); if (++failed >= 3) stop("Three searches failed, so it stopped."); continue; }
  // The live site doesn't know the option yet, and would answer with everyone's sales.
  if (json.ukOnly !== true) stop("The site didn't search UK sellers alone. Has that change gone live?");
  for (const k of Object.keys(who)) who[k] += json.sellers?.[k] || 0;
  if (json.hasNextPage) cut++;
  sales.push(...json.comps); asked.push(...s.cards);
  console.log(`  ${String(json.comps.length).padStart(4)} UK sales${json.hasNextPage ? ", more to come" : ""}${json.cached ? " (kept)" : ""}  ${s.query}`);
  if (!json.cached) await new Promise((r) => setTimeout(r, 1500));
}
if (!asked.length) stop("Nothing came back.");

const held = new Map();
for (const ids of chunks(asked.map((r) => r.cardmarket_id), 150)) for (const r of await call(`sold_cards?select=id,pence,used&pence=not.is.null&id=in.(${ids.join(",")})`)) held.set(Number(r.id), r);
const out = asked.map((r) => {
  const card = { ...cardFromRow(r) }; card.q = queryForCard(card);
  const by = salesOf(card, total, sales);
  const prices = Object.fromEntries(Object.entries(by).map(([kind, list]) => { const p = priceCard(card, list); return [kind, { pence: p.pence, used: p.used }]; }));
  return { id: r.cardmarket_id, number: card.number, name: card.name, rarity: card.rarity, prices, kept: held.get(Number(r.cardmarket_id))?.pence ?? null };
});
const n = (kind, least) => out.filter((o) => (o.prices[kind]?.used || 0) >= least && o.prices[kind].pence != null).length, line = (a, b) => console.log(`  ${a.padEnd(34)}${b}`);
console.log(`\nsellers: ${who.uk} said UK, ${who.unsaid} said nothing (read as UK), ${who.abroad} from abroad and left out · ${cut} of ${searches.length} searches had more to give\n`);
line(`${out.length} cards`, `3+ sales   ${MIN_UK_SALES}+ sales`);
for (const [kind, name] of [["plain", "ordinary copy"], ["reverse", "reverse holo, pattern not said"], ["energy", "energy pattern"], ["ball", "ball pattern"], ["cosmos", "cosmos holo"]]) line(name, `${String(n(kind, 3)).padStart(6)}   ${String(n(kind, MIN_UK_SALES)).padStart(6)}`);
for (const [rarity, xs] of Map.groupBy(out, (o) => o.rarity)) line(rarity, `${xs.filter((o) => (o.prices.plain?.used || 0) >= MIN_UK_SALES).length} of ${xs.length} ordinary copies on ${MIN_UK_SALES}+`);
const both = out.filter((o) => o.kept && (o.prices.plain?.used || 0) >= MIN_UK_SALES).map((o) => ({ ...o, r: o.prices.plain.pence / o.kept })).sort((a, b) => a.r - b.r);
if (both.length) {
  console.log(`\nagainst the ${both.length} prices already kept: middle ${both[both.length >> 1].r.toFixed(2)}x, ${both.filter((o) => Math.abs(o.r - 1) <= 0.1).length} within 10%, ${both.filter((o) => Math.abs(o.r - 1) <= 0.2).length} within 20%`);
  both.forEach((o) => console.log(`  ${o.number} ${o.name.padEnd(30)} £${(o.prices.plain.pence / 100).toFixed(2)} on ${o.prices.plain.used}, kept £${(o.kept / 100).toFixed(2)}`));
}
if (argOf("--out")) writeFileSync(argOf("--out"), JSON.stringify({ set, at: new Date().toISOString(), searches: searches.length, who, cut, cards: out }, null, 1));
