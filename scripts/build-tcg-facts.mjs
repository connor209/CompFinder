/**
 * Who drew each card and when it came out: apps/public/data/tcg-facts.json.
 *
 *   node scripts/build-tcg-facts.mjs                 (~2 minutes, 21k requests)
 *   node scripts/build-tcg-facts.mjs --from cards.json sets.json
 *
 * The catalogue has neither fact. TCGdex publishes both, with the Cardmarket
 * product id on most cards, so the join is by id rather than by name. Run it
 * when a set comes out: a card missing from this file still has a price, it
 * just has no artist, and its era comes from the set name if we know the set.
 *
 * Shape, kept small because it is read on every cold start:
 *   sets     { "swsh7": ["Evolving Skies", "2021-08-27"] }
 *   artists  { "Ryota Murayama": ["swsh7-211", …] }
 *   cm       { "574273": "swsh7-215" }
 */
import { TCGDEX_API } from "./lib/image-sources.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { slugify } from "../apps/public/lib/slug.js";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "apps/public/data/tcg-facts.json");
const BASE = TCGDEX_API;

async function get(path) {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(BASE + path, { signal: AbortSignal.timeout(20000) });
      if (res.ok) return res.json();
      if (res.status === 404) return null;
    } catch { /* retried */ }
    await new Promise((r) => setTimeout(r, 500 * (i + 1)));
  }
  throw new Error(`TCGdex did not answer for ${path}`);
}

async function pool(items, size, work) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < items.length) { const i = next++; out[i] = await work(items[i]); }
  }));
  return out;
}

async function pull() {
  const full = await pool(await get("/sets"), 8, (s) => get(`/sets/${encodeURIComponent(s.id)}`));
  // "tcgp" is the phone game, whose cards don't exist on card.
  const kept = full.filter((s) => s && s.serie?.id !== "tcgp");
  const ids = kept.flatMap((s) => (s.cards || []).map((c) => c.id));
  const cards = await pool(ids, 12, (id) => get(`/cards/${encodeURIComponent(id)}`));
  return {
    sets: kept.map((s) => ({ id: s.id, name: s.name, date: s.releaseDate })),
    cards: cards.filter(Boolean).map((c) => ({
      id: c.id, ill: c.illustrator || null,
      cm: (c.variants_detailed || []).map((v) => v.thirdParty?.cardmarket).filter(Boolean)
    }))
  };
}

const at = process.argv.indexOf("--from");
const src = at > 0
  ? {
      cards: JSON.parse(readFileSync(process.argv[at + 1], "utf8"))
        .map((c) => ({ ...c, cm: c.cm.map((v) => (Array.isArray(v) ? v[4] : v)).filter(Boolean) })),
      sets: JSON.parse(readFileSync(process.argv[at + 2], "utf8"))
    }
  : await pull();

// One artist, one spelling. TCGdex carries "KEIICHIRO ITO" and "Keiichiro Ito"
// style repeats; the slug is what the page is addressed by, so the commonest
// spelling under each slug is the name shown.
const spellings = new Map();
for (const c of src.cards) {
  if (!c.ill) continue;
  const slug = slugify(c.ill);
  if (!slug) continue;
  if (!spellings.has(slug)) spellings.set(slug, { names: new Map(), ids: [] });
  const e = spellings.get(slug);
  e.names.set(c.ill, (e.names.get(c.ill) || 0) + 1);
  e.ids.push(c.id);
}
const artists = {};
for (const e of [...spellings.values()].sort((a, b) => b.ids.length - a.ids.length)) {
  artists[[...e.names].sort((a, b) => b[1] - a[1])[0][0]] = e.ids.sort();
}
const cm = {};
for (const c of src.cards) for (const id of c.cm) if (!cm[id]) cm[id] = c.id;
const sets = Object.fromEntries(src.sets.map((s) => [s.id, [s.name, s.date || null]]));

writeFileSync(OUT, JSON.stringify({ built: new Date().toISOString().slice(0, 10), sets, artists, cm }));
console.log(`${Object.keys(sets).length} sets, ${Object.keys(artists).length} artists, ${Object.keys(cm).length} Cardmarket ids`);
