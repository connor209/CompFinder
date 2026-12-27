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
import { buildMarket, windowDates, indexDates, isBoardCard } from "../apps/public/lib/market/build.js";
import { makeFacts } from "../apps/public/lib/market/facts.js";
import { makeRest, pool, chunks } from "./lib/rest.mjs";
import { euroRate } from "./lib/euro-rate.mjs";

const dry = process.argv.includes("--dry-run");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const { call, keyset, upsert, remove } = makeRest(url, key);

// Asked first, so a missing table is one plain line rather than a crash at the end.
let saved = 0;
try {
  await call("market_snapshots?select=as_of&limit=1");
  saved = (await keyset("market_cards", "cardmarket_id")).length;
} catch (err) {
  if (!err.missing) throw err;
  console.log("::error::market_snapshots or market_cards doesn't exist yet: run supabase/migrations/052_market.sql in Supabase.");
  if (!dry) process.exit(1);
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
const dates = indexDates(held, asOf);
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

const rate = await euroRate({ call, upsert }, { dry });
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
// How the dearest cards in each era really moved, to check an index line that
// looks too good: the middle card, how many rose, and how many had a price.
if (dry) for (const lane of Object.keys(snapshot.index)) {
  const ids = new Set(cards.filter((c) => c.lane === lane).map((c) => c.cardmarket_id));
  const top = [...series].filter(([id, s]) => ids.has(id) && s.get(dates[0]) >= 20).sort((a, b) => b[1].get(dates[0]) - a[1].get(dates[0])).slice(0, 150);
  console.log(`check ${lane}: ` + dates.map((d) => {
    const r = top.map(([, s]) => s.get(d) / s.get(dates[0])).filter(Number.isFinite).sort((a, b) => a - b);
    return `${d.slice(5)} mid ${(r[r.length >> 1] * 100).toFixed(0)} up ${r.filter((x) => x > 1.02).length}/${r.length}`;
  }).join(" | "));
}
console.log(`no artist: ${cards.filter((c) => !c.artist).length}, no era: ${cards.filter((c) => !c.lane).length} of ${cards.length} · snapshot ${Math.round(JSON.stringify(snapshot).length / 1024)}KB`);

if (dry) { console.log("\nDry run: nothing written."); process.exit(0); }
// A build that found almost nothing is a broken read, not a quiet market.
// Yesterday's page beats an empty one.
if (cards.length < Math.max(1000, saved * 0.6)) { console.error(`Only ${cards.length} cards (${saved} saved now); refusing to replace the last snapshot.`); process.exit(1); }
await pool(chunks(cards, 500), 4, (c) => upsert("market_cards", c, "cardmarket_id"));
await upsert("market_snapshots", [{ as_of: asOf, payload: snapshot, built_at: new Date().toISOString() }], "as_of");
// A card that has dropped under €1 or lost its price would otherwise keep its last one for ever.
await remove("market_cards", `as_of=lt.${asOf}`);
console.log(`\nSaved ${cards.length} cards and the ${asOf} snapshot.`);
