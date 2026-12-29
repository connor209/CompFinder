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
import { savedDays } from "./lib/whole-days.mjs";
import { euroRate } from "./lib/euro-rate.mjs";

const dry = process.argv.includes("--dry-run");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const { call, keyset, upsert, remove } = makeRest(url, key);

// Asked first, so a missing table is one plain line rather than a crash at the end.
let stored = [];
try {
  await call("market_snapshots?select=as_of&limit=1");
  stored = (await keyset("market_cards", "cardmarket_id")).map((r) => r.cardmarket_id);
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
// Cards under €1 too: the ordinary copy of a £75 promo is usually a 10c common.
const catalogue = await keyset("card_catalog", "cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game", "game=eq.pokemon&collector_number=not.is.null");

const held = [...new Set([...await savedDays(call, rows.map((r) => r.cardmarket_id)), asOf])].sort();
const windows = windowDates(held, asOf);
const dates = indexDates(held, asOf);
// Today's come from today's prices, which are saved before the history is.
const byDate = new Map([[asOf, new Map(rows.map((r) => [r.cardmarket_id, latest.get(r.cardmarket_id)]))]]);
const wanted = [...new Set([...Object.values(windows).filter(Boolean), ...dates])].filter((d) => d !== asOf);
for (const d of wanted) byDate.set(d, new Map());
await pool(wanted.flatMap((d) => chunks(rows.map((r) => r.cardmarket_id), 200).map((ids) => [d, ids])), 8, async ([d, ids]) => {
  for (const r of await call(`cm_price_history?select=cardmarket_id,trend,avg7,low&as_of=eq.${d}&cardmarket_id=in.(${ids})`)) byDate.get(d).set(r.cardmarket_id, r);
});
const series = new Map();
for (const r of rows) {
  const points = new Map();
  for (const d of dates) { const p = byDate.get(d)?.get(r.cardmarket_id); if (Number(p?.avg7) > 0) points.set(d, p); }
  if (points.size) series.set(r.cardmarket_id, points);
}

const rate = await euroRate({ call, upsert }, { dry });
const facts = JSON.parse(readFileSync(new URL("../apps/public/data/tcg-facts.json", import.meta.url), "utf8"));
const past = Object.fromEntries(Object.entries(windows).map(([w, d]) => [w, d ? byDate.get(d) : null]));
const { snapshot, cards } = buildMarket({ rows, catalogue, latest, past, series, dates, windows, asOf, rate, factsFor: makeFacts(facts) });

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
// A line that looks too good: Actions, with "index check" ticked (probe-index.mjs).
console.log(`no artist: ${cards.filter((c) => !c.artist).length}, no era: ${cards.filter((c) => !c.lane).length} of ${cards.length} · snapshot ${Math.round(JSON.stringify(snapshot).length / 1024)}KB`);

if (dry) { console.log("\nDry run: nothing written."); process.exit(0); }
// A build that found almost nothing is a broken read, not a quiet market.
// Yesterday's page beats an empty one.
if (cards.length < Math.max(1000, stored.length * 0.6)) { console.error(`Only ${cards.length} cards (${stored.length} saved now); refusing to replace the last snapshot.`); process.exit(1); }
await pool(chunks(cards, 500), 4, (c) => upsert("market_cards", c, "cardmarket_id"));
await upsert("market_snapshots", [{ as_of: asOf, payload: snapshot, built_at: new Date().toISOString() }], "as_of");
// A card that has dropped under €1 or lost its price would otherwise keep its last one for ever.
await remove("market_cards", `as_of=lt.${asOf}`);
// A second run in a day finds the first one's rows with today's date on.
const have = new Set(cards.map((c) => c.cardmarket_id)), gone = stored.filter((id) => !have.has(id));
await pool(chunks(gone, 200), 4, (ids) => remove("market_cards", `cardmarket_id=in.(${ids})`));
console.log(`\nSaved ${cards.length} cards and the ${asOf} snapshot. ${gone.length} cards no longer listed.`);
