/**
 * What is behind an era's index line? Read-only, no SoldComps requests.
 *
 *   node scripts/probe-index.mjs
 *
 * For every weekly date it prints the same basket the index uses, measured
 * four ways, how many cards were exactly what they were the week before (a
 * source that stopped updating), and Magic as a control: a swing Magic shares
 * is Cardmarket's file, not Pokémon's market. Actions: Build the market pages,
 * with "index check" ticked.
 */
import { readFileSync } from "node:fs";
import { cardFromRow } from "../apps/public/lib/card-query.js";
import { isBoardCard } from "../apps/public/lib/market/build.js";
import { makeFacts, LANES } from "../apps/public/lib/market/facts.js";
import { trimmedMean } from "../apps/public/lib/market/signals.js";
import { makeRest, pool, chunks } from "./lib/rest.mjs";

const { call, keyset } = makeRest(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const facts = makeFacts(JSON.parse(readFileSync(new URL("../apps/public/data/tcg-facts.json", import.meta.url), "utf8")));

const held = (await call("cm_price_history?cardmarket_id=eq.574273&select=as_of,trend,avg7,low&order=as_of.asc"));
console.log(`days held: ${held.length}\n${held.map((r) => r.as_of.slice(2)).join(" ")}`);
const asOf = held.at(-1).as_of;
const ago = (d) => Math.round((Date.parse(asOf) - Date.parse(d)) / 864e5);
const dates = held.map((r) => r.as_of).filter((d) => ago(d) <= 119);
const weekly = dates.filter((d) => ago(d) % 7 === 0);

const priced = await keyset("cm_price_latest", "cardmarket_id,avg7", "game=eq.pokemon&id_category=eq.51&or=(avg7.gte.5,trend.gte.5,avg30.gte.5)");
const rows = (await pool(chunks(priced.map((r) => r.cardmarket_id), 150), 6, (ids) =>
  call(`card_catalog?select=cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game,image_small&cardmarket_id=in.(${ids})`))).flat().filter(isBoardCard);
const magic = (await keyset("cm_price_latest", "cardmarket_id,avg7", "game=eq.magic&id_category=eq.1&avg7.gte.20")).map((r) => r.cardmarket_id);

const groups = { magic: magic.map((id) => ({ id, label: String(id) })) };
for (const l of Object.keys(LANES)) groups[l] = [];
for (const r of rows) { const l = facts(r).lane; const c = cardFromRow(r); if (l) groups[l].push({ id: r.cardmarket_id, set: c.set, label: `${c.name} ${c.number} ${c.set}` }); }

const n = (v) => (Number(v) > 0 ? Number(v) : NaN);
const med = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };

/** Copies on sale near the average: below this the average is a mix of conditions. */
const sane = (r, f) => n(r?.low) >= n(r?.[f]) * 0.3 && n(r?.low) <= n(r?.[f]) * 2;
const geo = (xs) => { const t = trimmedMean(xs.filter(Number.isFinite).map(Math.log), 0.15); return t == null ? NaN : Math.exp(t); };

for (const [lane, members] of Object.entries(groups)) {
  if (lane === "magic" && !process.argv.includes("--magic")) continue;
  const base = weekly[0];
  const got = new Map();
  const load = async (ds, ids) => { await pool(ds.flatMap((d) => chunks(ids, 150).map((c) => [d, c])), 8, async ([d, c]) => {
    for (const r of await call(`cm_price_history?select=cardmarket_id,trend,avg7,low&as_of=eq.${d}&cardmarket_id=in.(${c})`)) got.set(`${r.cardmarket_id}|${d}`, r);
  }); };
  const at = (id, d) => got.get(`${id}|${d}`);
  await load(weekly, members.map((m) => m.id));
  const all = members.filter((m) => n(at(m.id, base)?.avg7) >= 20).sort((a, b) => n(at(b.id, base).avg7) - n(at(a.id, base).avg7));
  const variants = {
    "today's: 150 dearest, mean": [all.slice(0, 150), "avg7", trimmedMean, () => true],
    "150, geometric": [all.slice(0, 150), "avg7", geo, () => true],
    "all, geometric": [all, "avg7", geo, () => true],
    "all, middle card": [all, "avg7", med, () => true],
    "all, trend, geometric": [all, "trend", geo, () => true],
    "all, cheapest copy": [all, "low", geo, () => true],
    "backed both days, geo": [all, "avg7", geo, (a, b) => sane(a, "avg7") && sane(b, "avg7")],
    "backed both days, trend": [all, "trend", geo, (a, b) => sane(a, "trend") && sane(b, "trend")],
    "NOT backed at start, geo": [all, "avg7", geo, (a) => !sane(a, "avg7")],
    "backed at start, geo": [all, "avg7", geo, (a) => sane(a, "avg7")]
  };
  console.log(`\n=== ${lane}: ${all.length} cards over 20 euros on ${base}\n${"".padEnd(28)}${weekly.map((d) => d.slice(5).padStart(6)).join("")}   cards used`);
  for (const [name, [basket, f, avg, ok]] of Object.entries(variants)) {
    const used = [];
    const line = weekly.map((d) => {
      const r = basket.filter((m) => at(m.id, d) && ok(at(m.id, base), at(m.id, d))).map((m) => n(at(m.id, d)[f]) / n(at(m.id, base)[f])).filter(Number.isFinite);
      used.push(r.length);
      return r.length ? (avg(r) * 100).toFixed(1).padStart(6) : "     -";
    });
    console.log(name.padEnd(28) + line.join("") + `   ${Math.min(...used)}-${Math.max(...used)}`);
  }
}
