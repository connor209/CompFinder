/**
 * Keeps the graded sales our price searches bring back (migration 068). The
 * prices leave slabs out; this files each one under its card, company and grade.
 *
 *   node scripts/keep-slabs.mjs             # what has been searched since last time
 *   node scripts/keep-slabs.mjs --all       # every search we hold, as after a rule change
 *   node scripts/keep-slabs.mjs --dry-run   # everything, counted and shown, nothing saved
 *
 * Reads saved searches only, so it spends no lookups. Last in track-sold.yml, after
 * the morning's searches. Visitors' searches are in there too, which is why it reads
 * the saved copies rather than being called by each job.
 */
import { cardFromRow, queryForCard } from "../apps/public/lib/card-query.js";
import { cacheKeyFor } from "../apps/public/lib/cache-key.js";
import { cardsOfSet } from "../apps/public/lib/set-cards.js";
import { setTotal } from "../apps/public/lib/set-totals.js";
import { slabsOf } from "../apps/public/lib/slab-sales.js";
import { SOLD_WINDOWS } from "../apps/public/lib/windows.js";
import { cardsOf, salesOf, setOfSearch } from "./lib/bulk-sold.mjs";
import { fingerprint } from "./lib/fingerprint.mjs";
import { chunks, makeRest, pool } from "./lib/rest.mjs";

const ROW = 9; // post_facets: when this last ran, and on which rules
const dry = process.argv.includes("--dry-run"), all = dry || process.argv.includes("--all");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const { call, keyset, upsert, remove } = makeRest(url, key), started = new Date();
if (!dry) try { await call("slab_sales?select=card_id&limit=1"); } catch (err) {
  if (!err.missing) throw err;
  console.log("::warning::Graded sales aren't kept yet: run supabase/migrations/068_slab_sales.sql."); process.exit(0);
}

const rules = fingerprint(["apps/public/lib/slab-sales.js", "apps/public/lib/printing-of.js", "scripts/lib/bulk-sold.mjs"]);
const last = (await call(`post_facets?select=payload&id=eq.${ROW}`))[0]?.payload;
// An hour's overlap: a search can be saved while this is reading.
const since = !all && last?.rules === rules ? new Date(Date.parse(last.at) - 3600000).toISOString() : null;

const rows = await keyset("card_catalog", "cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game", "game=eq.pokemon");
const [mine, held] = await Promise.all([keyset("sold_cards", "id,q", "", "id"), keyset("post_items", "id,q", "kind=eq.card&lang=eq.en&q=not.is.null", "id")]);
const byId = new Map(rows.map((r) => [Number(r.cardmarket_id), r])), sets = Map.groupBy(rows, (r) => r.expansion), cards = new Map();
const byKey = (q, id) => { const r = byId.get(Number(id)); if (r) for (const days of SOLD_WINDOWS) cards.set(cacheKeyFor(q, true, days), { ...cardFromRow(r), q }); };
// One product a page: the one whose price we keep, if there is one, or the ordinary copy.
const english = new Set(held.map((h) => byId.get(Number(h.id))?.expansion));
for (const [set, xs] of sets) if (english.has(set)) for (const c of cardsOfSet(xs)) byKey(c.q, c.id);
for (const c of mine) byKey(c.q, c.id);

const keys = [];
for (let after = ""; ;) {
  const page = await call(`soldcomps_cache?select=cache_key,query&sold=is.true&cache_key=gt.${after}${since ? `&fetched_at=gte.${since}` : ""}&order=cache_key.asc&limit=1000`);
  keys.push(...page);
  if (page.length < 1000) break;
  after = page.at(-1).cache_key;
}
const wanted = keys.map((k) => ({ ...k, card: cards.get(k.cache_key), set: cards.has(k.cache_key) ? null : setOfSearch(k.query) })).filter((k) => k.card || k.set);
console.log(`${keys.length} saved searches${since ? ` since ${since.slice(0, 16)}` : ""} · ${wanted.filter((k) => k.card).length} for one card · ${wanted.filter((k) => k.set).length} shared by a set`);

const kept = new Map(), seen = new Map(), where = new Map();
let results = 0;
const take = (card, comps, printing, found = comps) => {
  for (const s of slabsOf(card, comps, printing)) { const k = `${s.card_id}|${s.printing}|${s.item_id}|${s.sold_on}`; kept.set(k, s); where.set(k, comps.find((c) => String(c._source?.itemId) === s.item_id)?.title); }
  const at = `${Number(card.id)}|${printing}`;
  if (!seen.has(at)) seen.set(at, new Set());
  for (const c of found) seen.get(at).add(String(c._source?.itemId ?? ""));
};
const setCards = new Map();
const ofSet = (set) => { if (!setCards.has(set)) setCards.set(set, cardsOf(sets.get(set) || []).map((r) => { const c = cardFromRow(r); c.q = queryForCard(c); return c; })); return setCards.get(set); };
await pool(chunks(wanted, 40), 4, async (some) => {
  const got = new Map((await call(`soldcomps_cache?select=cache_key,payload&cache_key=in.(${some.map((k) => k.cache_key).join(",")})`)).map((r) => [r.cache_key, r.payload?.comps || []]));
  for (const k of some) {
    const comps = got.get(k.cache_key) || [];
    results += comps.length;
    if (k.card) take(k.card, comps, "plain");
    else for (const c of ofSet(k.set)) for (const [printing, xs] of Object.entries(salesOf(c, setTotal(k.set), comps))) take(c, xs, printing);
  }
});

const sales = [...kept.values()], count = (f) => sales.filter(f).length, tally = (f) => [...Map.groupBy(sales, f)].map(([k, xs]) => [k, xs.length]).sort((a, b) => b[1] - a[1]);
console.log(`${results} results read · ${sales.length} graded sales of ${new Set(sales.map((s) => s.card_id)).size} cards · ${count((s) => s.uk)} from UK sellers · ${count((s) => s.company && s.grade)} say both company and grade`);
console.log(`companies: ${tally((s) => s.company || "not said").map((x) => x.join(" ")).join(", ")}`);
console.log(`grades: ${tally((s) => s.grade ?? "not said").map((x) => x.join(": ")).join(", ")}`);
const tiers = [...Map.groupBy(sales.filter((s) => s.company && s.grade), (s) => `${s.card_id}|${s.printing}|${s.company} ${s.grade}${s.special ? " special" : ""}${s.first ? " first" : ""}`)];
console.log(`${tiers.filter(([, xs]) => xs.length >= 3).length} prices for one grade of one card on 3 sales or more, over ${new Set(tiers.filter(([, xs]) => xs.length >= 3).map(([k]) => k.split("|")[0])).size} cards`);
if (dry) {
  // For reading by eye: an even spread of them, the ones we couldn't read, and prices far from their own grade's.
  const say = ([k, s]) => console.log(`  ${s.company || "?"} ${s.grade ?? "?"}${s.special ? "*" : ""} £${(s.pence / 100).toFixed(2)} ${s.printing} [${byId.get(s.card_id)?.name} ${byId.get(s.card_id)?.collector_number}] ${where.get(k)}`);
  const list = [...kept], spread = (xs, n) => xs.filter((_, i) => i % Math.max(1, Math.floor(xs.length / n)) === 0).slice(0, n);
  console.log("\na spread:"); spread(list, 40).forEach(say);
  console.log("\nnot fully read:"); spread(list.filter(([, s]) => !s.company || !s.grade), 40).forEach(say);
  const mid = new Map(tiers.map(([k, xs]) => [k, xs.length >= 4 && xs.map((x) => x.pence).sort((a, b) => a - b)[xs.length >> 1]]));
  const odd = list.filter(([, s]) => { const m = mid.get(`${s.card_id}|${s.printing}|${s.company} ${s.grade}${s.special ? " special" : ""}${s.first ? " first" : ""}`); return m && (s.pence > m * 3 || s.pence < m / 3); });
  console.log(`\n${odd.length} over 3x away from their own grade's middle:`); spread(odd, 40).forEach(say);
  console.log("dry run: nothing saved."); process.exit(0);
}

for (const part of chunks(sales, 500)) await upsert("slab_sales", part, "card_id,printing,item_id,sold_on");
// A sale kept before that this run saw and no longer believes comes out again.
let gone = 0;
await pool(chunks([...new Set([...seen.keys()].map((k) => k.split("|")[0]))], 20), 4, async (ids) => {
  for (let at = 0; ; at += 1000) {
    const old = await call(`slab_sales?select=card_id,printing,item_id,sold_on&card_id=in.(${ids.join(",")})&order=card_id,printing,item_id,sold_on&limit=1000&offset=${at}`);
    const bad = old.filter((r) => seen.get(`${r.card_id}|${r.printing}`)?.has(r.item_id) && !kept.has(`${r.card_id}|${r.printing}|${r.item_id}|${r.sold_on}`));
    for (const r of bad) await remove("slab_sales", `card_id=eq.${r.card_id}&printing=eq.${r.printing}&item_id=eq.${r.item_id}&sold_on=eq.${r.sold_on}`);
    gone += bad.length;
    if (old.length < 1000) break;
  }
});
await upsert("post_facets", [{ id: ROW, payload: { rules, at: started.toISOString() }, as_of: started.toISOString().slice(0, 10) }], "id");
console.log(`saved${gone ? `, and took out ${gone} we no longer believe` : ""}.`);
