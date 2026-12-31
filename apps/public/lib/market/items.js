/**
 * Everything with a Cardmarket price that a post, or the sealed and Japanese
 * pages, can show: English cards, Japanese cards and sealed products.
 *
 * Filled nightly by scripts/build-post-items.mjs (migration 053). Every read
 * degrades to null before that has run, and none of them can reach SoldComps.
 */
import { createPublicClient } from "../supabase.js";
import { namePattern, named, pokemonOn } from "./pokemon.js";
import { eraSpan } from "../eras.js";
import { SEALED_ERAS_ROW } from "./sealed-eras.js";
import { pastTheEnd } from "./read.js";
import { CARD_TYPES, LANGS, SEALED_TYPES, itemPath, itemSearch } from "./items-shared.js";

export { CARD_TYPES, LANGS, SEALED_TYPES, itemPath, itemSearch };

export const ITEM_COLUMNS = "id,kind,lang,q,name,number,set_name,set_slug,lane,released,rarity,card_type,sealed_type,artist,artist_slug,image,pence,low_pence,week_pct,month_pct,quarter_pct,as_of";

/** post_facets: 1 is the Studio's menus, 2 every Pokémon with a priced card, 3 the sets and 4 the cards they rank (lib/set-board-store.js). */
export const POKEMON_ROW = 2;

const num = (v) => (v == null ? null : Number(v));
export function shapeItem(r) {
  return {
    id: Number(r.id), kind: r.kind, lang: r.lang, q: r.q || null, name: r.name, number: r.number || null, set: r.set_name || null, setSlug: r.set_slug || null,
    lane: r.lane || null, released: r.released || null, rarity: r.rarity || null, cardType: r.card_type || null, sealedType: r.sealed_type || null,
    artist: r.artist || null, artistSlug: r.artist_slug || null, image: r.image || null, pence: num(r.pence), lowPence: num(r.low_pence),
    week: num(r.week_pct), month: num(r.month_pct), quarter: num(r.quarter_pct), asOf: r.as_of
  };
}

const SORTS = { value: ["pence", false], cheap: ["pence", true], up: ["month_pct", false], down: ["month_pct", true], new: ["released", false], old: ["released", true] };
const words = (q) => String(q || "").normalize("NFKC").split(/[\s,]+/).map((w) => w.replace(/[^\p{L}\p{N}'’.♀♂&-]/gu, "")).filter(Boolean).slice(0, 6);
const escapeRe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Items for a list: { rows, total }, or null when the table can't be read.
 *
 * `name` matches WHOLE words, so "Mew" is never Mewtwo. `q` is somebody
 * typing, so it matches parts of words, in the name, the number or the set.
 */
export async function loadItems({ kind, lang, name, q, set, era, lane, artist, cardType, sealedType, rarity, min, max, withPicture, noPicture, sort = "value", page = 1, size = 48 } = {}) {
  try {
    let query = createPublicClient().from("post_items").select(ITEM_COLUMNS, { count: "exact" });
    const eq = { kind, lang, set_slug: set, lane, artist_slug: artist, card_type: cardType, sealed_type: sealedType, rarity };
    for (const [col, v] of Object.entries(eq)) if (v) query = query.eq(col, v);
    // Japan's eras start on different days, so which dates depends on the language.
    if (era) query = query.or(["en", "ja"].map((l) => { const s = eraSpan(era, l); return `and(lang.eq.${l},released.gte.${s.from}${s.to ? `,released.lt.${s.to}` : ""})`; }).join(","));
    if (min) query = query.gte("pence", min);
    if (max) query = query.lte("pence", max);
    if (withPicture) query = query.not("image", "is", null);
    if (noPicture) query = query.is("image", null);
    for (const w of words(name)) query = query.filter("name", "imatch", `(^|[^[:alnum:]])${escapeRe(w)}($|[^[:alnum:]])`);
    for (const w of words(q)) query = query.or(`name.ilike."%${w}%",number.ilike."${w}%",set_name.ilike."%${w}%"`);
    const [col, ascending] = SORTS[sort] || SORTS.value;
    if (col !== "pence") query = query.not(col, "is", null);
    const { data, error, count } = await query.order(col, { ascending }).order("id").range((page - 1) * size, page * size - 1);
    if (pastTheEnd(error)) return { rows: [], total: 0 };
    if (error) { console.error("post items:", error.message); return null; }
    // Empty with nothing asked for is a table that hasn't been filled yet, not "nothing matches".
    if (!count && ![name, q, set, era, lane, artist, cardType, sealedType, rarity, min, max, noPicture].some(Boolean) && sort === "value") return null;
    return { rows: (data || []).map(shapeItem), total: count || 0 };
  } catch (err) {
    console.error("post items:", err?.message);
    return null;
  }
}

/** Items by id, in the order asked for. Null when the table can't be read. */
export async function loadItemsById(ids) {
  try {
    const { data, error } = await createPublicClient().from("post_items").select(ITEM_COLUMNS).in("id", ids);
    if (error) { console.error("post items:", error.message); return null; }
    const by = new Map((data || []).map((r) => [Number(r.id), shapeItem(r)]));
    return ids.map((id) => by.get(Number(id))).filter(Boolean);
  } catch (err) {
    console.error("post items:", err?.message);
    return null;
  }
}

/** { sets: [{ slug, name, kind, lang, lane, released, count }], artists: [{ slug, name, count }], rarities: [text], asOf } */
export async function loadFacets() {
  try {
    const { data, error } = await createPublicClient().from("post_facets").select("payload").eq("id", 1).maybeSingle();
    if (error) { console.error("post facets:", error.message); return null; }
    return data?.payload || null;
  } catch (err) {
    console.error("post facets:", err?.message);
    return null;
  }
}

/** How sealed has moved by era: { asOf, month, quarter, eras } (sealed-eras.js), or null before the morning job has written it. */
export async function loadSealedEras() {
  try {
    const { data, error } = await createPublicClient().from("post_facets").select("payload").eq("id", SEALED_ERAS_ROW).maybeSingle();
    if (error) { console.error("sealed eras:", error.message); return null; }
    return data?.payload?.eras?.some((e) => e.quarter != null || e.month != null) ? data.payload : null;
  } catch (err) { console.error("sealed eras:", err?.message); return null; }
}

/** Every card of one Pokémon, dearest first, or null when the table can't be read. */
export async function loadPokemonCards(species) {
  try {
    const db = createPublicClient(), rows = [];
    // A thousand rows is the most one read returns. Mew's net brings in every Mewtwo.
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from("post_items").select(ITEM_COLUMNS).eq("kind", "card").ilike("name", namePattern(species))
        .order("pence", { ascending: false }).order("id").range(from, from + 999);
      if (error) { console.error("pokemon cards:", error.message); return null; }
      rows.push(...data);
      if (data.length < 1000) break;
    }
    return rows.filter((r) => pokemonOn(r.name, r.card_type).some((s) => s.slug === species.slug)).map(shapeItem);
  } catch (err) {
    console.error("pokemon cards:", err?.message);
    return null;
  }
}

/** { asOf, list: [{ no, name, slug, gen, en, ja, pence, image }] } in Pokédex order, or null before the nightly job has written it. */
export async function loadPokemonIndex() {
  try {
    const { data, error } = await createPublicClient().from("post_facets").select("payload").eq("id", POKEMON_ROW).maybeSingle();
    if (error) { console.error("pokemon index:", error.message); return null; }
    const list = named(data?.payload?.pokemon);
    return list.length ? { asOf: data.payload.asOf, list } : null;
  } catch (err) {
    console.error("pokemon index:", err?.message);
    return null;
  }
}

export default { loadItems, loadItemsById, loadFacets, loadPokemonCards, loadPokemonIndex, itemPath, itemSearch, SEALED_TYPES, LANGS, CARD_TYPES };
