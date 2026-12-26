/**
 * The nightly market build behind Last Comp's market pages.
 *
 *   node scripts/build-market.mjs --dry-run     # work it out and print it, write nothing
 *   node scripts/build-market.mjs               # and save it (needs migration 052)
 *
 * Reads the Cardmarket price tables the app's nightly job fills, and writes
 * market_snapshots (one row a day) and market_cards (one row a card). Costs no
 * SoldComps requests. Needs NEXT_PUBLIC_SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY. .github/workflows/market.yml runs it daily.
 */
import { readFileSync } from "node:fs";
import { buildMarket, windowDates, isBoardCard } from "../apps/public/lib/market/build.js";
import { makeFacts } from "../apps/public/lib/market/facts.js";

const dry = process.argv.includes("--dry-run");
const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const HEAD = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

async function call(path, init = {}) {
  let last;
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(`${url}/rest/v1/${path}`, { ...init, headers: { ...HEAD, ...(init.headers || {}) }, signal: AbortSignal.timeout(30000) });
      if (res.ok) return init.method === "POST" ? null : await res.json();
      last = new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) { last = err; }
    await new Promise((r) => setTimeout(r, 700 * (i + 1)));
  }
  throw last;
}
async function pool(items, size, work) {
  const out = []; let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < items.length) { const i = next++; out[i] = await work(items[i]); } }));
  return out;
}
const chunks = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** Every row, by walking the key rather than an offset, so nothing is missed or repeated. */
async function keyset(table, select, filter) {
  const out = [];
  let after = 0;
  for (;;) {
    const page = await call(`${table}?select=${select}&${filter}&cardmarket_id=gt.${after}&order=cardmarket_id.asc&limit=1000`);
    if (!page.length) return out;
    out.push(...page);
    after = page[page.length - 1].cardmarket_id;
  }
}

const priced = await keyset("cm_price_latest", "cardmarket_id,as_of,avg,low,trend,avg1,avg7,avg30", "game=eq.pokemon&id_category=eq.51&or=(avg7.gte.1,trend.gte.1,avg30.gte.1)");
const asOf = priced.map((r) => r.as_of).sort().at(-1);
if (!asOf) { console.error("cm_price_latest is empty: the app's nightly price job has never run."); process.exit(1); }
const latest = new Map(priced.filter((r) => r.as_of === asOf).map((r) => [r.cardmarket_id, r]));
console.log(`${latest.size} Pokémon cards over €1 as of ${asOf}`);

const rows = (await pool(chunks([...latest.keys()], 150), 6, (ids) =>
  call(`card_catalog?select=cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game,image_small&cardmarket_id=in.(${ids})`)
)).flat().filter(isBoardCard);
console.log(`${rows.length} of them English singles`);

// The guide is daily, so an always-traded card's history (Umbreon VMAX 215,
// Evolving Skies) is the list of days we hold.
const held = (await call("cm_price_history?cardmarket_id=eq.574273&select=as_of&order=as_of.asc")).map((r) => r.as_of);
const windows = windowDates(held, asOf);
// The index is one point a week, ending today.
const dates = held.filter((d) => Math.round((Date.parse(asOf) - Date.parse(d)) / 86400000) % 7 === 0);
if (dates.at(-1) !== asOf) dates.push(asOf);
const wanted = [...new Set([...Object.values(windows).filter(Boolean), ...dates])];

const byDate = new Map(wanted.map((d) => [d, new Map()]));
const jobs = wanted.flatMap((d) => chunks(rows.map((r) => r.cardmarket_id), 200).map((ids) => [d, ids]));
await pool(jobs, 8, async ([d, ids]) => {
  for (const r of await call(`cm_price_history?select=cardmarket_id,trend,avg7,low&as_of=eq.${d}&cardmarket_id=in.(${ids})`)) byDate.get(d).set(r.cardmarket_id, r);
});
const series = new Map();
for (const r of rows) {
  const points = new Map();
  for (const d of dates) { const v = Number(byDate.get(d)?.get(r.cardmarket_id)?.avg7); if (v > 0) points.set(d, v); }
  if (points.size) series.set(r.cardmarket_id, points);
}

const fx = await call("fx_rates?pair=eq.EURGBP&select=rate").catch(() => []);
const rate = Number(fx[0]?.rate) || 0.85;
const facts = JSON.parse(readFileSync(new URL("../apps/public/data/tcg-facts.json", import.meta.url), "utf8"));
const past = Object.fromEntries(Object.entries(windows).map(([w, d]) => [w, d ? byDate.get(d) : null]));
const { snapshot, cards } = buildMarket({ rows, latest, past, series, dates, windows, asOf, rate, factsFor: makeFacts(facts) });

const p = (v) => (v == null ? "    —" : `${v > 0 ? "+" : ""}${(v * 100).toFixed(0)}%`.padStart(5));
const line = (r) => `    ${p(r.pct)}  £${(r.wasPence / 100).toFixed(2)} → £${(r.pence / 100).toFixed(2)}  ${r.name} ${r.number} · ${r.set}${r.why ? `  [${r.why}]` : ""}`;
console.log(`rate ${rate} · windows ${JSON.stringify(windows)} · counts ${JSON.stringify(snapshot.counts)}`);
for (const [lane, b] of Object.entries(snapshot.boards)) for (const win of ["week", "month"]) for (const dir of ["up", "down"]) {
  console.log(`\n${lane} ${win} ${dir} (${b[win][dir].length})`);
  for (const r of b[win][dir].slice(0, dry ? 10 : 3)) console.log(line(r));
}
console.log(`\nsleepers (${snapshot.sleepers.length})`); snapshot.sleepers.slice(0, 12).forEach((r) => console.log(line(r)));
console.log("\nnot counted"); snapshot.refused.forEach((r) => console.log(line(r)));
for (const [lane, i] of Object.entries(snapshot.index)) console.log(`index ${lane}: ${i ? `${i.size} cards, ${i.points.map((x) => x.value).join(" ")}` : "none"}`);
console.log(`no artist: ${cards.filter((c) => !c.artist).length}, no era: ${cards.filter((c) => !c.lane).length} of ${cards.length} · snapshot ${Math.round(JSON.stringify(snapshot).length / 1024)}KB`);

if (dry) { console.log("\nDry run: nothing written."); process.exit(0); }
// A build that found almost nothing is a broken read, not a quiet market.
// Yesterday's page beats an empty one.
if (cards.length < 1000) { console.error(`Only ${cards.length} cards; refusing to replace the last snapshot.`); process.exit(1); }
const upsert = (table, body, on) => call(`${table}?on_conflict=${on}`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(body) });
await pool(chunks(cards, 500), 4, (c) => upsert("market_cards", c, "cardmarket_id"));
await upsert("market_snapshots", [{ as_of: asOf, payload: snapshot }], "as_of");
console.log(`\nSaved ${cards.length} cards and the ${asOf} snapshot.`);
