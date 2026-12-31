/**
 * Near mint, lightly, moderately and heavily played prices for older, valuable
 * cards, off the condition UK sellers pick on eBay, and what the accepted Best
 * Offers among them really went for (migrations 069 and 070).
 *
 *   node scripts/price-conditions.mjs --dry-run     # who is due, nothing looked up
 *   node scripts/price-conditions.mjs               # today's few
 *   node scripts/price-conditions.mjs --limit 5     # fewer
 *
 * Four searches a card, six lookups at most, or two searches where too few played
 * ones sold: about 450 cards, each about once a month. Runs in "Track eBay sold prices", out of the same 260 a day, before the
 * tracker, which takes what is left (sweep_runs says how many this used).
 */
import { applyOffers, offerRows } from "../apps/public/lib/offers.js";
import { LEAST_SALES, conditionLook, overlap } from "../apps/public/lib/card-condition.js";
import { cacheKeyFor } from "../apps/public/lib/cache-key.js";
import { cardFromRow, queryForCard } from "../apps/public/lib/card-query.js";
import { DEFAULT_SOLD_WINDOW } from "../apps/public/lib/windows.js";
import { ours } from "../apps/public/lib/budget.js";
import { auditHeaders } from "./lib/audit-headers.mjs";
import { PASS, SET, dueCards, filterWorks, roomFor } from "./lib/conditions.mjs";
import { makeRest, pool } from "./lib/rest.mjs";
import { DAILY_LIMIT, leftToday, readLook } from "./lib/track-sold.mjs";
import { lookups } from "./lib/usage.mjs";

const args = process.argv.slice(2), dry = args.includes("--dry-run"), at = args.indexOf("--limit"), limit = at < 0 ? Infinity : Number(args[at + 1]);
const stop = (why) => { console.error(`::error::${why}`); process.exit(1); };
if (at >= 0 && (!Number.isInteger(limit) || limit < 1)) stop("--limit wants a whole number.");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) stop("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
const BASE = (process.env.PUBLIC_SITE_URL || "https://comp-finder-public.vercel.app").replace(/\/$/, "");
const { call, keyset, upsert, remove, patch } = makeRest(url, key), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const gbp = (p) => (p == null ? "–" : `£${(p / 100).toFixed(2)}`);

// Asked before anything is spent: a price we can't keep is a lookup wasted.
let kept = [];
try { await call("offer_prices?select=item_id&limit=1"); kept = await keyset("condition_prices", "card_id,q,looked_at,hp_used", "", "card_id"); } catch (err) {
  if (!err.missing) throw err;
  console.log("::warning::Condition prices need supabase/migrations/069_condition_prices.sql and 070_four_conditions.sql. Nothing was looked up.");
  if (!dry) process.exit(0);
}
const [looks, items] = await Promise.all([keyset("sold_cards", "id,q,uk_pence,uk_used,looked_at,tried_at", "", "id"), keyset("post_items", "id,released", "kind=eq.card&lang=eq.en&q=not.is.null", "id")]);
const { all, due } = dueCards({ looks, items, kept });
const used = (await call(`sweep_runs?select=lookups&done_at=gte.${new Date().toISOString().slice(0, 10)}`)).reduce((n, r) => n + r.lookups, 0);
const usage = (await lookups(BASE))?.usage || null, left = leftToday(new Map(looks.map((l) => [l.id, l])), ours(usage, DAILY_LIMIT)) - used;
const today = due.slice(0, Math.min(limit, roomFor(left)));
console.log(`${all.length} older cards at £50 or more · ${due.length} due · ${left} of today's lookups left · doing ${today.length}`);
if (dry) { today.forEach((l) => console.log(`  ${gbp(l.uk_pence).padStart(10)}  ${l.q}`)); console.log("dry run: nothing looked up, nothing saved."); process.exit(0); }
if (!today.length) process.exit(0);

const cards = new Map((await call(`card_catalog?select=cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game&cardmarket_id=in.(${today.map((l) => l.id)})`)).map((r) => { const c = cardFromRow(r); return [Number(r.cardmarket_id), { ...c, q: queryForCard(c) }]; }));
let spent = 0, failed = 0, inARow = 0, nextStart = 0;
const turn = () => { const t = Math.max(Date.now(), nextStart); nextStart = t + 1500; return wait(t - Date.now()); };
async function look(query, condition) {
  if (inARow >= 5) return null;
  await turn();
  try {
    const res = await fetch(`${BASE}/api/price`, { method: "POST", headers: auditHeaders(), body: JSON.stringify({ query, sold: true, soldAfterDays: DEFAULT_SOLD_WINDOW, ukOnly: true, condition }), signal: AbortSignal.timeout(60000) });
    const json = await res.json().catch(() => ({}));
    if (!json.ok) throw new Error(`HTTP ${res.status} ${json.error || ""}`.trim());
    // An older site would answer with every condition together.
    if (json.condition !== condition) stop("The site didn't search by condition. Has that change gone live?");
    inARow = 0; spent += json.lookups || 0;
    return json;
  } catch (err) { inARow++; failed++; console.log(`  ✗ ${condition}: ${query}: ${err.message}`); return null; }
}

const found = [], shared = { "near mint and played": [], "near mint and lightly played": [], "near mint and moderately played": [], "lightly and moderately played": [] };
await pool(today, 3, async (l) => {
  const card = cards.get(Number(l.id));
  if (!card) return;
  const nm = await look(card.q, "nm"), played = nm && await look(card.q, "played");
  if (!played) return;
  shared["near mint and played"].push(overlap(nm.comps, played.comps));
  // Under three played ones and none of the three can have a price, so it isn't asked which they were.
  const split = played.comps.length >= LEAST_SALES, lp = split && await look(card.q, "lp"), mp = lp && await look(card.q, "mp");
  if (split && !mp) return;
  if (split) {
    shared["near mint and lightly played"].push(overlap(nm.comps, lp.comps));
    shared["near mint and moderately played"].push(overlap(nm.comps, mp.comps));
    shared["lightly and moderately played"].push(overlap(lp.comps, mp.comps));
  }
  found.push({ card, offers: [...new Map([...offerRows(nm.comps), ...offerRows(played.comps)].map((r) => [`${r.item_id}|${r.sold_on}`, r])).values()], row: { card_id: card.id, q: card.q, ...conditionLook(card, { nm: nm.comps, played: played.comps, ...(split ? { lp: lp.comps, mp: mp.comps } : {}), known: l.uk_pence }), looked_at: new Date().toISOString() } });
});
// Counted whatever happens next, or the tracker would think the day's were still there.
if (spent) await call("sweep_runs", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify([{ set_name: SET, pass: PASS, lookups: spent, failed }]) });
const works = Object.entries(shared).map(([which, looks]) => [which, filterWorks(looks)]), same = works.find(([, w]) => w === "no");
if (same) stop(`eBay gave the same sales for ${same[0]}, so its filter isn't being applied. Nothing was saved.`);
if (works[0][1] === "unsure" || (shared["lightly and moderately played"].length && works.slice(1).every(([, w]) => w === "unsure"))) { console.log(`${spent} lookups. Too few sales to be sure the condition filter was applied, so nothing was saved.`); process.exit(failed && !found.length ? 1 : 0); }

let moved = 0, offers = 0;
await pool(found, 4, async ({ card, row, offers: rows }) => {
  await upsert("condition_prices", [row], "card_id");
  if (!rows.length) return;
  await upsert("offer_prices", rows, "item_id,sold_on"); offers += rows.length;
  // The card's own page counts the same sales: put what was paid there too, off the search we already hold.
  const cacheKey = cacheKeyFor(card.q, true, DEFAULT_SOLD_WINDOW), [held] = await call(`soldcomps_cache?select=payload,fetched_at&cache_key=eq.${cacheKey}`);
  const next = held && applyOffers(held.payload?.comps, rows);
  if (!next?.changed) return;
  const payload = { ...held.payload, comps: next.comps };
  // Not if somebody has looked it up again since we read it. That look has the offers already.
  if (!(await patch(`soldcomps_cache?cache_key=eq.${cacheKey}&fetched_at=eq.${encodeURIComponent(held.fetched_at)}`, { payload })).length) return;
  const again = readLook(card, payload, new Date(held.fetched_at));
  await upsert("sold_cards", [again.row], "id");
  if (again.sales.length) await upsert("sold_sales", again.sales, "card_id,item_id,sold_on");
  if (again.dropped.length) await remove("sold_sales", `card_id=eq.${card.id}&item_id=in.(${again.dropped.join(",")})`);
  moved++;
});
const FOUR = ["nm", "lp", "mp", "hp"], priced = (row) => FOUR.filter((k) => row[`${k}_pence`]).length;
for (const { row } of found) console.log(`  ${FOUR.map((k) => `${k.toUpperCase()} ${gbp(row[`${k}_pence`]).padStart(9)} (${row[`${k}_used`]})`).join(" · ")}  ${row.q}`);
console.log(`${found.length} cards · ${[4, 3, 2, 1, 0].map((n) => `${found.filter((f) => priced(f.row) === n).length} with ${n || "no"}`).join(", ")} of the four prices · ${offers} accepted offers found, ${moved} cards' own prices worked out again with them · ${spent} lookups, ${failed} failed`);
if (inARow >= 5) stop("Stopped after 5 failures in a row.");
