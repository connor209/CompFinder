/**
 * Which Pokémon a card is, and what /pokemon shows.
 *
 * The catalogue has a name and nothing else, so the name is read against the
 * real list of species (species.js, from PokéAPI). Whole words only and
 * the longest name first: "Mewtwo" is never Mew, "Porygon-Z" is never Porygon,
 * and "Gengar & Mimikyu GX" is both of them. A name that could be either of
 * two, like a Nidoran with no ♂ or ♀, is on neither page.
 *
 * Nothing here touches a database. Server only: the browser never needs the
 * list, so don't import it into a client component.
 */
import { stripAsk } from "../grade-ask.js";
import { SPECIES, pokemonOn, speciesBySlug, wordsOf } from "./pokemon-name.js";

export { SPECIES, pokemonOn, speciesBySlug };
export const pokemonPath = (slug) => `/pokemon/${slug}`;

/**
 * The Pokémon a card page's address is about. Only what comes before the
 * card's number is read, because sets are named after Pokémon too: "Rayquaza
 * 22/107 Deoxys" is not a Deoxys. With no number the first name is the card.
 */
export function pokemonInQuery(query) {
  const words = stripAsk(String(query || "")).split(/\s+/);
  const at = words.findIndex((w, i) => i > 0 && /^#?[a-z]{0,5}\d/i.test(w));
  return at > 0 ? pokemonOn(words.slice(0, at).join(" ")) : pokemonOn(words.join(" ")).slice(0, 1);
}

/** What to ask the database for: a net wide enough for every spelling. pokemonOn() decides. */
export const namePattern = (species) => `%${species.name.match(/[a-z0-9]+/gi).join("%")}%`;

/**
 * Every Pokémon with a priced card, in Pokédex order, from post_items rows:
 * [{ slug, en, ja, pence, image }]. The price and picture are its dearest card's.
 */
export function pokemonIndex(rows) {
  const by = new Map();
  for (const r of rows) {
    if (r.kind !== "card" || !(r.pence > 0)) continue;
    for (const { slug } of pokemonOn(r.name, r.card_type)) {
      if (!by.has(slug)) by.set(slug, { slug, en: 0, ja: 0, pence: 0, image: null, at: 0 });
      const p = by.get(slug);
      p[r.lang === "ja" ? "ja" : "en"]++;
      p.pence = Math.max(p.pence, r.pence);
      if (r.image && r.pence > p.at) { p.image = r.image; p.at = r.pence; }
    }
  }
  return SPECIES.filter((s) => by.has(s.slug)).map((s) => { const { at, ...p } = by.get(s.slug); return p; });
}

/** Names back onto a stored index. A slug we no longer know is dropped. */
export const named = (index) => (index || []).map((p) => ({ ...speciesBySlug(p.slug), ...p })).filter((p) => p.no);

/**
 * Three either side in the Pokédex, wrapping at the ends, among the ones with
 * cards. So every page is linked to from six others, and none is a dead end.
 */
export function neighbours(index, slug, each = 3) {
  const at = index.findIndex((p) => p.slug === slug), n = index.length;
  if (at < 0) return [];
  const steps = [...Array(each).keys()].flatMap((i) => [i - each, i + 1]).sort((a, b) => a - b);
  return [...new Set(steps.map((d) => index[(at + d + n * each) % n]))].filter((p) => p.slug !== slug);
}

/** Somebody typing. Parts of names count here, so "mew" finds both, Mew first. */
export function searchPokemon(index, q) {
  const typed = wordsOf(q).join("");
  if (!typed) return index;
  const exact = new Set(pokemonOn(q, "pokemon").map((s) => s.slug));
  const hits = index.filter((p) => exact.has(p.slug) || wordsOf(p.name).join("").includes(typed));
  return [...hits.filter((p) => exact.has(p.slug)), ...hits.filter((p) => !exact.has(p.slug))];
}

/** One or two cards isn't a page worth sending anybody to from a search engine. */
export const MIN_FOR_INDEX = 3;
/** A canonical or a noindex, never both and never neither. `plain` is false on a filtered or later page. */
export const pokemonDirectives = (path, { count, plain }) => (plain && count >= MIN_FOR_INDEX
  ? { alternates: { canonical: path } } : { robots: { index: false, follow: true } });
