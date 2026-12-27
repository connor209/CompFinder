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
const pc = (v) => (Number.isFinite(v) ? (v * 100).toFixed(0) : "-").padStart(5);

for (const [lane, members] of Object.entries(groups)) {
  const base = weekly[0];
  const got = new Map();
  const load = async (ds, ids) => { await pool(ds.flatMap((d) => chunks(ids, 150).map((c) => [d, c])), 8, async ([d, c]) => {
    for (const r of await call(`cm_price_history?select=cardmarket_id,trend,avg7,low&as_of=eq.${d}&cardmarket_id=in.(${c})`)) got.set(`${r.cardmarket_id}|${d}`, r);
  }); };
  const at = (id, d) => got.get(`${id}|${d}`);
  await load([base], members.map((m) => m.id));
  const basket = members.filter((m) => n(at(m.id, base)?.avg7) >= 20).sort((a, b) => n(at(b.id, base).avg7) - n(at(a.id, base).avg7)).slice(0, 150);
  await load(dates, basket.map((m) => m.id));
  const ratio = (d, f, from = base) => basket.map((m) => n(at(m.id, d)?.[f]) / n(at(m.id, from)?.[f]));
  console.log(`\n=== ${lane}: ${basket.length} cards, dearest ${basket.slice(0, 3).map((m) => m.label).join("; ")}`);
  console.log("date       avg7trim avg7mid trendmid lowmid | same as day before: avg7 trend low | has avg7");
  dates.forEach((d, i) => {
    const prev = dates[i - 1];
    const same = (f) => (prev ? basket.filter((m) => at(m.id, d) && at(m.id, prev) && n(at(m.id, d)[f]) === n(at(m.id, prev)[f])).length : 0);
    console.log(`${d}  ${pc(trimmedMean(ratio(d, "avg7")))} ${pc(med(ratio(d, "avg7")))} ${pc(med(ratio(d, "trend")))} ${pc(med(ratio(d, "low")))} | ${same("avg7")} ${same("trend")} ${same("low")} | ${basket.filter((m) => n(at(m.id, d)?.avg7) > 0).length}`);
  });
  if (lane === "magic") continue;
  const peak = weekly.reduce((a, d) => (trimmedMean(ratio(d, "avg7")) > trimmedMean(ratio(a, "avg7")) ? d : a));
  const bySet = {}; basket.forEach((m, i) => (bySet[m.set] ||= []).push(ratio(peak, "avg7")[i]));
  console.log(`at the peak (${peak}) by set: ${Object.entries(bySet).sort((a, b) => b[1].length - a[1].length).slice(0, 14).map(([s, r]) => `${s} ${pc(med(r)).trim()} (${r.length})`).join(", ")}`);
  for (const m of [...basket.slice(0, 10), ...basket.filter((_, i) => i >= 10 && i % 9 === 0)]) console.log(`${m.label.slice(0, 44).padEnd(44)} avg7 ${weekly.map((d) => at(m.id, d)?.avg7 ?? "-").join(" ")}\n${"".padEnd(44)} trnd ${weekly.map((d) => at(m.id, d)?.trend ?? "-").join(" ")}\n${"".padEnd(44)} low  ${weekly.map((d) => at(m.id, d)?.low ?? "-").join(" ")}`);
}
