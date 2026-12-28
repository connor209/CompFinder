/**
 * Adds the Pokémon cards Cardmarket has and our catalogue doesn't.
 *
 *   node scripts/update-catalogue.mjs --dry-run   # what it would add, write nothing
 *   node scripts/update-catalogue.mjs             # and add them
 *   node scripts/update-catalogue.mjs --check     # number the sets we already hold and count the misses, write nothing
 *
 * Runs every morning before build-market.mjs. The catalogue was a file loaded
 * by hand, so between August and December 2026 it fell 4,120 cards behind
 * while the prices for those cards arrived every night with nothing to say
 * what they were.
 *
 * It only ever adds. A card already in the catalogue is never touched, and one
 * whose number isn't certain is written to cards-to-add.csv instead, which is
 * laid out for import-catalog.mjs: fill in the blanks and load it.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { languageOf } from "../apps/public/lib/resolve.js";
import { makeRest, pool, chunks } from "./lib/rest.mjs";
import { report } from "./lib/report.mjs";
import { tcgcsv } from "./lib/image-sources.mjs";
import { numKey } from "./lib/card-images.mjs";
import { indexProducts } from "./lib/post-items.mjs";
import { catalogueName, isPromoSet, notACard, numberCards, placeHeldSet, placeNewSet, rarityOf, worthReading } from "./lib/new-cards.mjs";

const PRODUCT_LISTS = "https://downloads.s3.cardmarket.com/productCatalog/productList";
const LEAST = 60000, MOST = 3000; // fewer held means a short read, more to add means something is wrong
const check = process.argv.includes("--check"), dry = check || process.argv.includes("--dry-run");
const out = process.env.CATALOGUE_REPORT || "catalogue-report";
mkdirSync(out, { recursive: true });

// CATALOGUE_CACHE keeps downloads in a folder, for working on this locally.
const cacheDir = process.env.CATALOGUE_CACHE;
if (cacheDir) mkdirSync(cacheDir, { recursive: true });
const kept = (name) => { const f = cacheDir && join(cacheDir, `${name}.json`); return f && existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; };
const keep = (name, body) => { if (cacheDir) writeFileSync(join(cacheDir, `${name}.json`), JSON.stringify(body)); };
const stop = (why) => { console.error(`::error::${why}`); process.exit(1); };

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const offline = dry && kept("catalogue");
if (!offline && (!url || !key)) stop("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
const { call, keyset } = makeRest(url, key);

async function productList(name) {
  const local = kept(name);
  if (local) return local.products;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`${PRODUCT_LISTS}/${name}.json`, { signal: AbortSignal.timeout(90000) });
      if (res.ok) { const body = await res.json(); if (body.products?.length) { keep(name, body); return body.products; } }
    } catch { /* tried again */ }
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
  return stop(`Cardmarket's ${name} wouldn't download. Nothing added; tomorrow's run tries again.`);
}

// -- what Cardmarket has and we don't ----------------------------------------
const [singles, nonsingles, held] = await Promise.all([productList("products_singles_6"), productList("products_nonsingles_6"),
  offline || keyset("card_catalog", "cardmarket_id,name,collector_number,rarity,expansion,expansion_code,category", "game=eq.pokemon")]);
if (held.length < LEAST) stop(`Only read ${held.length} catalogue rows, so everything else would look new. Nothing added.`);
const have = new Map(held.map((r) => [r.cardmarket_id, r]));
const sealed = Map.groupBy(nonsingles, (p) => p.idExpansion);
const exps = [...Map.groupBy(singles, (p) => p.idExpansion)].map(([id, ps]) => ({
  id, sealed: (sealed.get(id) || []).map((p) => p.name), held: ps.map((p) => have.get(p.idProduct)).filter(Boolean),
  all: ps.map((p) => ({ id: p.idProduct, name: p.name, added: p.dateAdded })), cards: ps.filter((p) => !have.has(p.idProduct)).map((p) => ({ id: p.idProduct, name: p.name, added: p.dateAdded }))
}));
const todo = exps.filter((e) => e.cards.length);
const missing = todo.reduce((n, e) => n + e.cards.length, 0);
console.log(`Cardmarket ${singles.length} Pokémon singles, catalogue ${held.length}: ${missing} missing, across ${todo.length} sets`);

// -- TCGplayer's copy of those sets ------------------------------------------
const tested = check ? exps.filter((e) => e.held.length > 9 && ["English", "Japanese"].includes(languageOf(e.held[0])) && e.all.some((c) => c.added >= "2023") && !e.all.some((c) => c.added < "2022-06")) : [];
const tcg = tcgcsv({ read: kept, write: keep });
const lists = await Promise.all(["en", "ja"].map((l) => tcg.groups(l)));
if (lists.some((l) => !l)) stop("TCGplayer's set lists wouldn't load. Nothing added; tomorrow's run tries again.");
const groups = [];
for (const g of worthReading(lists.flat(), [...todo, ...tested])) {
  const products = await tcg.products(g);
  if (products) groups.push({ ...g, products, index: indexProducts(products) }); else console.log(`::warning::${g.name} wouldn't load; its cards wait for tomorrow.`);
}
console.log(`${groups.length} TCGplayer sets read, ${tcg.stats.calls} requests`);

if (check) {
  let right = 0, wrong = 0, unsure = 0; const misses = [];
  for (const e of tested) {
    const set = placeHeldSet(e, groups);
    const cards = e.all.filter((c) => have.get(c.id)?.collector_number && !notACard(c.name));
    if (set.why) { unsure += cards.length; continue; }
    const { found, left } = numberCards(cards, set.theirs, [], { ordered: !isPromoSet(set.expansion) });
    unsure += left.length;
    for (const c of cards) {
      const f = found.get(c.id), r = have.get(c.id);
      if (!f) continue;
      if (numKey(f.number) === numKey(r.collector_number)) right++; else { wrong++; misses.push(`${r.name}, ${r.expansion}: we hold ${r.collector_number}, this says ${f.number}`); }
    }
  }
  console.log(`\nTested on ${tested.length} sets we hold, added since 2022: ${right} right, ${wrong} wrong (${(100 * wrong / (right + wrong)).toFixed(2)}%), ${unsure} left alone`);
  misses.slice(0, 40).forEach((m) => console.log(`  ${m}`));
}

// -- place them --------------------------------------------------------------
const names = new Map(held.map((r) => [r.expansion, languageOf(r)])), codes = new Set(held.map((r) => r.expansion_code));
const placed = new Map(todo.map((e) => [e, e.held.length ? placeHeldSet(e, groups) : placeNewSet(e, groups, { names, codes })]));
// Two new sets can't both be the same one of theirs.
for (const same of Map.groupBy([...placed].filter(([e, s]) => !s.why && !e.held.length), ([, s]) => s.group.id).values()) {
  if (same.length > 1) for (const [e, s] of same) placed.set(e, { why: `two of Cardmarket's new sets look like ${s.group.name}` });
}
const add = [], left = [], setLines = [];
for (const [e, set] of placed) {
  const cards = e.cards.filter((c) => !notACard(c.name)), skipped = e.cards.length - cards.length;
  const { found, left: unsure } = set.why ? { found: new Map(), left: cards.map((c) => ({ ...c, why: set.why })) } : numberCards(cards, set.theirs, e.held, { ordered: !isPromoSet(set.expansion) });
  for (const c of cards) {
    const f = found.get(c.id);
    if (f) add.push({ cardmarket_id: c.id, name: catalogueName(c.name), collector_number: f.number, rarity: rarityOf(f.rarity, set), expansion: set.expansion, expansion_code: set.code, game: "pokemon", category: "card", image_small: f.image, image_source: f.image ? "tcgplayer" : null });
  }
  const label = set.expansion || e.held[0]?.expansion || e.sealed[0] || `set ${e.id}`, code = set.code || e.held[0]?.expansion_code || "";
  left.push(...unsure.map((c) => ({ ...c, set: label, code, known: !!(set.expansion || e.held.length) })));
  setLines.push({ label, code, lang: set.lang || "", found: found.size, unsure: unsure.length, skipped, why: set.why || [...new Set(unsure.map((c) => c.why))].join("; ") });
}

// -- say so ------------------------------------------------------------------
setLines.sort((a, b) => b.found - a.found || b.unsure - a.unsure);
console.log(`\n${add.length} to add, ${left.length} not certain, ${missing - add.length - left.length} online codes and jumbo cards skipped\n`);
for (const r of setLines) console.log(`${String(r.found).padStart(4)} added ${String(r.unsure).padStart(4)} left  ${r.label}${r.code ? ` (${r.code}${r.lang && `, ${r.lang}`})` : ""}${r.why ? `: ${r.why}` : ""}`);
console.log("\nA few of them:");
for (const r of add.filter((_, i) => i % Math.ceil(add.length / 25 || 1) === 0)) console.log(`  ${r.cardmarket_id} ${r.name} ${r.collector_number} · ${r.expansion} · ${r.rarity || "no rarity"}`);
if (left.length) {
  const price = new Map(offline ? [] : (await pool(chunks(left.map((c) => c.id), 200), 4, (ids) => call(`cm_price_latest?select=cardmarket_id,avg7,trend&cardmarket_id=in.(${ids})`))).flat().map((r) => [r.cardmarket_id, Number(r.avg7 || r.trend) || 0]));
  left.sort((a, b) => (price.get(b.id) || 0) - (price.get(a.id) || 0));
  const cell = (v) => (/[",\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
  writeFileSync(join(out, "cards-to-add.csv"), ["cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game,category", ...left.map((c) => [c.id, catalogueName(c.name), "", "", c.known ? c.set : "", c.known ? c.code : "", "pokemon", "card"].map(cell).join(","))].join("\n") + "\n");
  writeFileSync(join(out, "why.csv"), ["cardmarket_id,name,set,euros,why", ...left.map((c) => [c.id, c.name, c.set, price.get(c.id) || "", c.why].map(cell).join(","))].join("\n") + "\n");
  console.log("\nMost expensive of the ones left:");
  for (const c of left.slice(0, 15)) console.log(`  €${price.get(c.id) || "?"} ${c.name} · ${c.set}: ${c.why}`);
}

if (dry) { console.log("\nNothing written."); process.exit(0); }
if (add.length > MOST) stop(`${add.length} new cards in one day isn't believable. Nothing added.`);
for (const some of chunks(add, 500)) await call("card_catalog?on_conflict=cardmarket_id", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify(some) });
console.log(`\nAdded ${add.length} cards.`);
await report(call, "catalogue", { added: add.length, left: left.length });
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `**Catalogue:** ${add.length} cards added, ${left.length} left for you in the catalogue-report download.\n\n`);
