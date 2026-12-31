/**
 * Everything a Last Comp post can be made of: English cards, Japanese cards
 * and sealed products, each with a price and (mostly) a picture.
 *
 *   node scripts/build-post-items.mjs --dry-run              # print it, write nothing
 *   node scripts/build-post-items.mjs                        # and save it (migration 053)
 *   node scripts/build-post-items.mjs --pictures             # and read every picture again
 *
 * Runs straight after build-market.mjs, whose market_cards rows are the
 * English half. Sealed names come from Cardmarket's public product list;
 * pictures, Japanese release dates and the supporter flag from tcgcsv, a daily
 * copy of TCGplayer's catalogue. That is ~690 paced requests, so it is read on
 * a Monday, until one full run has been saved, or with --pictures. On other days those
 * facts are kept from the rows already saved, and a source that fails never
 * blanks anything.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { cardFromRow } from "../apps/public/lib/card-query.js";
import { slugify } from "../apps/public/lib/slug.js";
import { indexDates, windowDates } from "../apps/public/lib/market/build.js";
import { laneForDate } from "../apps/public/lib/market/facts.js";
import { pokemonIndex } from "../apps/public/lib/market/pokemon.js";
import { POKEMON_ROW } from "../apps/public/lib/market/items.js";
import { eraOf } from "../apps/public/lib/eras.js";
import { SEALED_ERAS_ROW, sealedEras } from "../apps/public/lib/market/sealed-eras.js";
import { judgeMove } from "../apps/public/lib/market/signals.js";
import { makeRest, pool, chunks } from "./lib/rest.mjs";
import { savedDays } from "./lib/whole-days.mjs";
import { euroRate } from "./lib/euro-rate.mjs";
import { tcgcsv } from "./lib/image-sources.mjs";
import {
  SEALED_CATEGORIES, sealedType, sealedLang, setFromSealed, sealedName, guidePrice, sealedMove, cardType, cardBase,
  indexProducts, matchGroup, matchSealed, arrangeGroups, findProduct, spellOut, withSex, SUBSET
} from "./lib/post-items.mjs";
import { nameKey } from "./lib/card-images.mjs";

const MIN_SEALED = 3, MIN_JAPANESE = 1; // euros
const PRODUCT_LISTS = "https://downloads.s3.cardmarket.com/productCatalog/productList";

const dry = process.argv.includes("--dry-run");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const { call, keyset, upsert, remove } = makeRest(url, key);

// POST_ITEMS_CACHE keeps downloads in a folder, for working on this locally.
const cacheDir = process.env.POST_ITEMS_CACHE;
if (cacheDir) mkdirSync(cacheDir, { recursive: true });
const kept = (name) => { const f = cacheDir && join(cacheDir, `${name}.json`); return f && existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; };
const keep = (name, body) => { if (cacheDir) writeFileSync(join(cacheDir, `${name}.json`), JSON.stringify(body)); };

/** One of Cardmarket's product lists, or null when it can't be read. */
async function productList(name) {
  const local = kept(name);
  if (local) return local.products;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`${PRODUCT_LISTS}/${name}.json`, { signal: AbortSignal.timeout(90000) });
      if (res.ok) { const body = await res.json(); keep(name, body); return body.products?.length ? body.products : null; }
    } catch { /* tried again */ }
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
  console.log(`::warning::Cardmarket's ${name} wouldn't download; keeping what's stored.`);
  return null;
}

// -- what is already saved --------------------------------------------------
let stored = new Map(), finished = false;
try {
  // Written last, so without it the first full read never finished.
  finished = (await call("post_facets?select=id&limit=1")).length > 0;
  stored = new Map((await keyset("post_items", "*", "", "id")).map((r) => [Number(r.id), r]));
} catch (err) {
  if (!err.missing) throw err;
  console.log("::warning::post_items doesn't exist yet: run supabase/migrations/053_post_items.sql in Supabase.");
  if (!dry) process.exit(0);
}
// Pictures chosen by hand in the Studio beat anything found here.
const hand = new Map(await keyset("hand_pictures", "id,image", "", "id").then((rows) => rows.map((r) => [Number(r.id), r.image]), (err) => {
  if (!err.missing) throw err;
  console.log("No pictures added by hand: that needs supabase/migrations/057_hand_pictures.sql.");
  return [];
}));
const pictures = process.argv.includes("--pictures") || !finished || new Date().getUTCDay() === 1;
console.log(`${stored.size} items saved already · pictures and set facts: ${pictures ? "read again" : "kept from those"}`);

// -- prices -----------------------------------------------------------------
const COLS = "cardmarket_id,as_of,id_category,avg,low,trend,avg1,avg7,avg30";
const over = (n) => `or=(avg7.gte.${n},trend.gte.${n},avg30.gte.${n})`;
let market = await keyset("market_cards", "*");
const singles = await keyset("cm_price_latest", COLS, `game=eq.pokemon&id_category=eq.51&${over(MIN_JAPANESE)}`);
const sealed = await keyset("cm_price_latest", COLS, `game=eq.pokemon&id_category=in.(${Object.keys(SEALED_CATEGORIES)})&${over(MIN_SEALED)}`);
const asOf = singles.map((r) => r.as_of).sort().at(-1);
if (dry && !market.length) {
  // The very first dry run: the half before this one saved nothing either.
  console.log("::notice::Nothing to try this half on yet. It works from the market half's saved cards, so it runs for the first time on the real run.");
  process.exit(0);
}
if (!asOf || !market.length) { console.error("No prices, or market_cards is empty: build-market.mjs has to run first."); process.exit(1); }
const latest = new Map([...singles, ...sealed].filter((r) => r.as_of === asOf).map((r) => [r.cardmarket_id, r]));
const rate = await euroRate({ call, upsert }, { dry });
const rarityOf = (r) => (!r || /^none$/i.test(r) ? null : r);
const pence = (eur) => (Number(eur) > 0 ? Math.round(Number(eur) * rate * 100) : null);
const round = (v) => (v == null ? null : Math.round(v * 1e4) / 1e4);

// -- sources ----------------------------------------------------------------
const lists = { non: await productList("products_nonsingles_6"), sing: pictures ? await productList("products_singles_6") : null };
const catalogue = (await pool(chunks([...new Set([...(lists.sing || []).map((p) => p.idProduct), ...latest.keys(), ...market.map((r) => r.cardmarket_id)])], 200), 6, (ids) =>
  call(`card_catalog?select=cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game,category,image_small&cardmarket_id=in.(${ids})`)
)).flat().filter((r) => (r.game || "pokemon") === "pokemon");
const cat = new Map(catalogue.map((r) => [r.cardmarket_id, r]));
// What we call English can change between that build and this one.
market = market.filter((m) => !cat.has(m.cardmarket_id) || cardFromRow(cat.get(m.cardmarket_id)).language === "English");
const english = new Map(market.map((r) => [r.cardmarket_id, r]));
console.log(`${latest.size} prices as of ${asOf} · ${cat.size} catalogue rows · ${market.length} English cards`);

const tcg = tcgcsv({ read: kept, write: keep });
const groups = [];
let unread = 0;
if (pictures) for (const lang of ["en", "ja"]) {
  const list = await tcg.groups(lang);
  if (!list) { console.log(`::warning::tcgcsv's ${lang} sets wouldn't load; keeping what's stored.`); unread++; continue; }
  for (const g of list) {
    // Twenty sets that wouldn't load is the site being down, not twenty bad sets.
    const products = unread < 20 ? await tcg.products(g) : null;
    if (!products) unread++;
    groups.push({ ...g, products: products || [], index: products && indexProducts(products) });
  }
}
if (pictures) console.log(`${groups.length} TCGplayer sets, ${unread} unread, ${tcg.stats.calls} requests`);
// A full, unbroken read may correct a saved fact. Anything less only adds.
const sure = pictures && groups.length > 400 && unread === 0 && !!lists.sing;

// -- sets -------------------------------------------------------------------
/** Catalogue cards by (language, set name). */
const setCards = new Map();
for (const r of catalogue) {
  const lang = { English: "en", Japanese: "ja" }[cardFromRow(r).language];
  if (!lang || !r.expansion) continue;
  const k = `${lang}|${r.expansion}`;
  if (!setCards.has(k)) setCards.set(k, { lang, name: r.expansion, code: r.expansion_code, cards: [] });
  setCards.get(k).cards.push({ number: r.collector_number, name: r.name });
}
const arranged = arrangeGroups(groups);
for (const s of setCards.values()) s.match = groups.length ? matchGroup(s, arranged) : null;

// What a Cardmarket expansion id is: by its singles in the catalogue, else by
// what its sealed products are called.
const exps = new Map();
const expOf = (id) => { if (!exps.has(id)) exps.set(id, { id, votes: new Map(), cards: [], sealed: [] }); return exps.get(id); };
for (const p of lists.sing || []) {
  const e = expOf(p.idExpansion), r = cat.get(p.idProduct);
  e.cards.push({ name: p.name });
  if (!r) continue;
  const l = cardFromRow(r).language, k = `${{ English: "en", Japanese: "ja" }[l] || "other"}|${r.expansion}`;
  e.votes.set(k, (e.votes.get(k) || 0) + 1);
}
for (const p of lists.non || []) if (SEALED_CATEGORIES[p.idCategory]) expOf(p.idExpansion).sealed.push(p);
const everySealed = { en: [], ja: [] };
for (const g of groups) for (const p of g.products) if (p.sealed) everySealed[g.lang].push({ ...p, group: g });

for (const e of exps.values()) {
  if (!e.sealed.length) continue;
  // A few stray cards filed under it don't say what an expansion is.
  const top = [...e.votes].filter(([, n]) => n >= e.cards.length * 0.3).sort((a, b) => b[1] - a[1])[0];
  const said = e.sealed.map((p) => sealedLang(p.name));
  if (top) {
    e.lang = top[0].slice(0, top[0].indexOf("|"));
    const s = setCards.get(top[0]);
    if (s) { e.name = s.name; e.match = s.match; }
  }
  if (!e.match && e.lang !== "other") {
    const name = setFromSealed(e.sealed.map((p) => p.name));
    const lang = e.lang || (said.includes("ja") ? "ja" : undefined);
    if (said.filter((l) => l === "other").length > said.length / 2) e.lang = "other";
    else if (groups.length) {
      e.match = matchGroup({ name, lang, cards: e.cards }, groups);
      if (e.match) { e.lang = e.match.group.lang; e.name = e.name || sealedName(name || e.match.group.name.replace(/^[^:]*: /, "")); }
    }
  }
  if (e.match || e.lang === "other" || !groups.length) continue;
  // A shelf for tins and boxes that belong to no set. Which language it is
  // gets settled by whose catalogue its products turn up in.
  const found = { en: 0, ja: 0 };
  for (const l of ["en", "ja"]) for (const p of e.sealed.slice(0, 60)) if (matchSealed(p.name, "", everySealed[l])) found[l]++;
  e.shelf = true;
  // The catalogue calling it Japanese is evidence, calling it English is only
  // its default. So English also needs the shelf to be mostly products we found.
  const least = Math.max(1, Math.min(e.sealed.length, 60) * 0.1);
  if (e.lang !== "ja") e.lang = found.en >= least && found.en >= found.ja * 4 ? "en" : found.ja >= least && found.ja > found.en ? "ja" : null;
}

/** A card's picture. One we copied from TCGplayer before is only kept while TCGplayer still agrees, so a wrong match can be put right. */
const cardPicture = (id, own, found, first) => {
  const copied = /tcgplayer/.test(own || "");
  return hand.get(id) || (first && !copied ? own : null) || found || (copied && sure ? null : own) || null;
};

// -- moves ------------------------------------------------------------------
const held = await savedDays(call, singles.map((r) => r.cardmarket_id));
const windows = windowDates(held, asOf);
const past = {};
async function loadPast(ids) {
  for (const [win, day] of Object.entries(windows)) {
    past[win] = new Map();
    if (day) await pool(chunks(ids, 200), 6, async (some) => {
      for (const r of await call(`cm_price_history?select=cardmarket_id,trend,avg7,low&as_of=eq.${day}&cardmarket_id=in.(${some})`)) past[win].set(r.cardmarket_id, r);
    });
  }
}
const moves = (row, judge) => Object.fromEntries(["week", "month", "quarter"].map((win) => {
  const then = past[win]?.get(row.cardmarket_id);
  return [`${win}_pct`, then ? round(judge(row, then)) : null];
}));
const cardMove = (now, then) => { const m = judgeMove(now, then); return m.ok ? m.pct : null; };

// -- cards ------------------------------------------------------------------
const items = [], skipped = [], tally = {};
const count = (k) => { tally[k] = (tally[k] || 0) + 1; };
// Supporters by name, for the printings TCGplayer hasn't got at that number.
const typeByName = new Map();
for (const g of groups) for (const p of g.products) {
  const t = !p.sealed && cardType(p.type, p.name);
  if (!t) continue;
  const k = nameKey(cardBase(p.name)), had = typeByName.get(k);
  typeByName.set(k, had && had !== t ? "mixed" : t);
}
const typeOf = (name) => { const t = typeByName.get(nameKey(cardBase(name))); return t && t !== "mixed" ? t : null; };
for (const m of market) {
  const r = cat.get(m.cardmarket_id);
  const f = r ? findProduct({ number: r.collector_number, name: r.name }, setCards.get(`en|${r.expansion}`), arranged) : { why: "not in the catalogue" };
  if (pictures && !m.image) count(`English, no art of its own: ${f.product?.image ? "found" : f.why || "no picture"}`);
  const { cardmarket_id: id, ...rest } = m;
  items.push({
    id, kind: "card", lang: "en", ...rest, name: withSex(m.name, r?.name), rarity: rarityOf(m.rarity), sealed_type: null, as_of: asOf,
    image: cardPicture(id, r?.image_small || m.image, f.product?.image, true), card_type: cardType(f.product?.type || f.type, m.name) || typeOf(m.name)
  });
}

const NOT_A_SINGLE = /\b(booster|elite trainer|theme deck|tin|bundle|blister|code card|online code|jumbo|oversized|playmat|sleeves)\b/i;
const japanese = catalogue.filter((r) => latest.has(r.cardmarket_id) && !english.has(r.cardmarket_id) && cardFromRow(r).language === "Japanese"
  // "Prismatic Evolutions: Additionals" is the English set's pattern holos, under a code that looks Japanese.
  && !/: Additionals$/.test(r.expansion || "") && (r.category || "card") === "card" && !NOT_A_SINGLE.test(r.name) && r.expansion);
const boxes = lists.non
  ? lists.non.filter((p) => latest.has(p.idProduct)).map((p) => ({ ...p, type: sealedType(p.name, p.idCategory) })).filter((p) => p.type)
  : [...stored.values()].filter((r) => r.kind === "sealed" && latest.has(Number(r.id))).map((r) => ({ idProduct: Number(r.id), name: r.name, type: r.sealed_type }));
await loadPast([...japanese.map((r) => r.cardmarket_id), ...boxes.map((p) => p.idProduct)]);

for (const r of japanese) {
  const row = latest.get(r.cardmarket_id), g = guidePrice(row);
  if (!g.eur) { skipped.push({ kind: "Japanese", name: `${cardFromRow(r).name} ${r.collector_number || ""} · ${r.expansion}`, row, why: g.why }); continue; }
  if (g.eur < MIN_JAPANESE) continue;
  const set = setCards.get(`ja|${r.expansion}`), f = findProduct({ number: r.collector_number, name: r.name }, set);
  if (pictures) count(`Japanese picture: ${f.product?.image ? "found" : f.why || "none"}`);
  const released = set?.match?.group.released || null;
  const setName = r.expansion.replace(/\s*\(Japanese\)$/i, "").replace(/ JP$/, "");
  items.push({
    id: r.cardmarket_id, kind: "card", lang: "ja", q: null, name: withSex(cardFromRow(r).name, r.name), number: r.collector_number, set_name: setName, set_slug: slugify(setName),
    lane: laneForDate(released), released, rarity: rarityOf(r.rarity), card_type: cardType(f.product?.type || f.type, r.name) || typeOf(r.name), sealed_type: null,
    artist: null, artist_slug: null, image: cardPicture(r.cardmarket_id, r.image_small, f.product?.image, false), pence: pence(g.eur), low_pence: pence(row.low), ...moves(row, cardMove), as_of: asOf
  });
}

// -- sealed -----------------------------------------------------------------
for (const p of boxes) {
  const row = latest.get(p.idProduct), was = stored.get(p.idProduct), said = sealedLang(p.name);
  const e = exps.get(p.idExpansion);
  const lang = said || (!e?.match && matchSealed(p.name, "", everySealed.en) ? "en" : null) || (e?.match || e?.shelf || e?.lang === "other" ? e.lang : null) || was?.lang || (e?.lang === "en" ? "en" : null);
  if (lang === "other") { count("sealed, another language"); continue; }
  if (!lang) { count("sealed, language unknown"); if (guidePrice(row, 4).eur) skipped.push({ kind: "Sealed", name: p.name, row, why: "can't tell which language it is" }); continue; }
  const g = guidePrice(row, 4);
  if (!g.eur) { skipped.push({ kind: "Sealed", name: p.name, row, why: g.why }); continue; }
  if (g.eur < MIN_SEALED) continue;

  const match = e?.match && e.match.group.lang === lang ? e.match : null;
  let hit = match && matchSealed(p.name, e.name, match.group.products.filter((x) => x.sealed)), group = match?.group || null;
  if (!hit) { const any = matchSealed(p.name, "", everySealed[lang]); if (any && any.image) { hit = any; if (!group) group = any.group; } }
  const own = !e?.shelf && match;
  const year = /^WCD (\d{4})/.exec(p.name)?.[1];
  const released = (own ? group.released : null) || hit?.released || (hit && !own ? group.released : null) || null;
  const setName = own ? sealedName(e.name).replace(/\s*\(Japanese\)$/i, "").replace(SUBSET, "") : null;
  if (pictures) count(`sealed picture: ${hit?.image ? "found" : "none"}`);
  items.push({
    id: p.idProduct, kind: "sealed", lang, q: null, name: lists.non ? sealedName(spellOut(p.name, hit)) : p.name, number: null, set_name: setName, set_slug: setName ? slugify(setName) : null,
    lane: laneForDate(released || (year ? `${year}-08-01` : null)), released, rarity: null, card_type: null, sealed_type: p.type, artist: null, artist_slug: null,
    image: hand.get(p.idProduct) || hit?.image || null, pence: pence(g.eur), low_pence: pence(row.low), ...moves(row, sealedMove), as_of: asOf
  });
}

// -- keep what this run couldn't look up --------------------------------------
if (!sure) for (const it of items) {
  const was = stored.get(it.id);
  if (was) for (const k of ["image", "card_type", "released", "lane", "set_name", "set_slug"]) it[k] ??= was[k] ?? null;
  if (was && !groups.length && it.kind === "sealed") it.name = was.name;
}

// -- sealed by era ------------------------------------------------------------
const quarter = windows.quarter, eraDates = quarter ? indexDates(held, asOf).filter((d) => d >= quarter) : [];
if (quarter && !eraDates.includes(quarter)) eraDates.unshift(quarter);
if (windows.month && !eraDates.includes(windows.month)) eraDates.push(windows.month);
eraDates.sort();
const inEra = new Map(items.filter((r) => r.kind === "sealed" && r.lang === "en").map((r) => [r.id, eraOf(r)?.key]).filter(([, e]) => e).map(([id, era]) => [id, { era, days: new Map() }]));
await pool(eraDates.flatMap((day) => chunks([...inEra.keys()], 200).map((ids) => ({ day, ids }))), 6, async ({ day, ids }) => {
  for (const r of await call(`cm_price_history?select=cardmarket_id,trend,low&as_of=eq.${day}&cardmarket_id=in.(${ids})`)) inEra.get(Number(r.cardmarket_id))?.days.set(day, { trend: Number(r.trend), low: Number(r.low) });
});
for (const [id, p] of inEra) if (latest.has(id)) p.days.set(asOf, { trend: Number(latest.get(id).trend), low: Number(latest.get(id).low) });
const eras = sealedEras([...inEra.values()], { dates: [...new Set([...eraDates, asOf])], asOf, month: windows.month, quarter });

// -- the Studio's menus -------------------------------------------------------
const tallyBy = (rows, k, make) => {
  const m = new Map();
  for (const r of rows) { const id = k(r); if (!id) continue; if (!m.has(id)) m.set(id, { ...make(r), count: 0 }); const f = m.get(id); f.count++; f.released ??= r.released; f.lane ??= r.lane; }
  return [...m.values()];
};
const facets = {
  asOf,
  sets: tallyBy(items, (r) => r.set_slug && `${r.kind}|${r.lang}|${r.set_slug}`, (r) => ({ slug: r.set_slug, name: r.set_name, kind: r.kind, lang: r.lang, lane: r.lane, released: r.released }))
    .sort((a, b) => String(b.released || "").localeCompare(String(a.released || "")) || a.name.localeCompare(b.name)),
  artists: tallyBy(items, (r) => r.artist_slug, (r) => ({ slug: r.artist_slug, name: r.artist })).filter((a) => a.count >= 8)
    .map(({ slug, name, count: n }) => ({ slug, name, count: n })).sort((a, b) => a.name.localeCompare(b.name)),
  rarities: tallyBy(items.filter((r) => r.kind === "card" && r.lang === "en"), (r) => r.rarity, (r) => ({ name: r.rarity })).sort((a, b) => b.count - a.count).slice(0, 24).map((r) => r.name)
};
const pokemon = pokemonIndex(items);

// -- report -------------------------------------------------------------------
const pct = (a, b) => `${a} of ${b} (${b ? Math.round((a / b) * 100) : 0}%)`;
const line = (r) => `    £${(r.pence / 100).toFixed(2).padStart(9)}  ${r.image ? "pic" : " - "}  ${r.name}${r.number ? ` ${r.number}` : ""} · ${r.set_name || "no set"} · ${r.released || "?"}${r.month_pct ? ` · month ${(r.month_pct * 100).toFixed(0)}%` : ""}`;
for (const [k, n] of Object.entries(tally).sort()) console.log(`  ${k}: ${n}`);
for (const [label, rows] of [
  ["English cards", items.filter((r) => r.kind === "card" && r.lang === "en")], ["Japanese cards", items.filter((r) => r.kind === "card" && r.lang === "ja")],
  ...["en", "ja"].flatMap((l) => [...new Set(items.map((r) => r.sealed_type))].filter(Boolean).sort().map((t) => [`${l} ${t}`, items.filter((r) => r.sealed_type === t && r.lang === l)]))
]) {
  console.log(`\n${label}: ${rows.length} · picture ${pct(rows.filter((r) => r.image).length, rows.length)} · era ${pct(rows.filter((r) => r.lane).length, rows.length)} · month move ${rows.filter((r) => r.month_pct != null).length}`);
  [...rows].sort((a, b) => b.pence - a.pence).slice(0, dry ? 12 : 3).forEach((r) => console.log(line(r)));
}
console.log(`\nLeft out over their price or language: ${skipped.length}`);
skipped.sort((a, b) => (b.row.trend || 0) - (a.row.trend || 0)).slice(0, dry ? 60 : 25).forEach((s) => console.log(`    ${s.kind} ${s.name}: ${s.why} (trend €${s.row.trend} avg7 €${s.row.avg7} low €${s.row.low})`));
const types = tallyBy(items.filter((r) => r.kind === "card"), (r) => r.card_type || "unknown", (r) => ({ name: r.card_type }));
console.log(`\ncard types: ${types.map((t) => `${t.name} ${t.count}`).join(", ")}`);
console.log(`facets: ${facets.sets.length} sets, ${facets.artists.length} artists, ${facets.rarities.length} rarities · ${items.length} items`);
console.log(`sealed by era, from ${quarter}: ${eras.map((e) => `${e.key} ${e.quarter == null ? "too few" : `${(e.quarter * 100).toFixed(1)}% (30 days ${e.month == null ? "too few" : `${(e.month * 100).toFixed(1)}%`}, ${e.n} products)`}`).join(" · ")}`);
console.log(`Pokémon with a priced card: ${pokemon.length}`);

if (dry) { console.log("\nDry run: nothing written."); process.exit(0); }
const nSealed = items.filter((r) => r.kind === "sealed").length;
if (items.length < 1500 || nSealed < 300 || items.length < stored.size * 0.6) {
  console.error(`Only ${items.length} items (${nSealed} sealed, ${stored.size} saved now); refusing to replace them.`); process.exit(1);
}
await pool(chunks(items, 500), 4, (c) => upsert("post_items", c, "id"));
await upsert("post_facets", [{ id: 1, payload: facets, as_of: asOf }, { id: POKEMON_ROW, payload: { asOf, pokemon }, as_of: asOf }, { id: SEALED_ERAS_ROW, payload: { asOf, month: windows.month, quarter, eras }, as_of: asOf }], "id");
await remove("post_items", `as_of=lt.${asOf}`);
// A second run in a day finds the first one's rows with today's date on.
const have = new Set(items.map((r) => r.id)), gone = [...stored.keys()].filter((id) => !have.has(id));
await pool(chunks(gone, 200), 4, (ids) => remove("post_items", `id=in.(${ids})`));
// A card's own page and the search box read the catalogue, so they get these too.
const learnt = items.filter((r) => r.kind === "card" && cat.has(r.id) && (cat.get(r.id).image_small || null) !== r.image)
  .map((r) => ({ cardmarket_id: r.id, name: cat.get(r.id).name, image_small: r.image, image_source: hand.has(r.id) ? "hand" : r.image ? "tcgplayer" : null }));
await pool(chunks(learnt, 500), 4, (c) => upsert("card_catalog", c, "cardmarket_id"));
console.log(`${learnt.length} pictures copied to the catalogue, ${gone.length} items no longer listed, ${hand.size} pictures added by hand.`);
console.log(`\nSaved ${items.length} items as of ${asOf}.`);
