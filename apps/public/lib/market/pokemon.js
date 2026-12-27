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
import LIST from "./species.js";
import { slugify } from "../slug.js";
import { stripAsk } from "../grade-ask.js";

/** Every Pokémon in National Pokédex order: { no, name, slug, gen }. */
export const SPECIES = LIST.map(([no, name, gen]) => ({ no, name, slug: slugify(name), gen }));
const BY_SLUG = new Map(SPECIES.map((s) => [s.slug, s]));
export const speciesBySlug = (slug) => BY_SLUG.get(slug) || null;
export const pokemonPath = (slug) => `/pokemon/${slug}`;

/**
 * A name as plain words. Cardmarket writes the attacks in square brackets and
 * the sex of a Nidoran the same way, so the second is read before the first
 * goes. Apostrophes close up, which is what keeps "Slowpoke's Tail" from being
 * a Slowpoke and lets "Farfetch’d" match however it was typed.
 */
function wordsOf(text) {
  return String(text || "")
    .replace(/\[(?:M|♂)\]|♂/g, " male ").replace(/\[(?:F|♀)\]|♀/g, " female ")
    .replace(/\[[^\]]*\]?|\([^)]*\)?/g, " ")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/['’‘`]/g, "").replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
}
const BY_WORDS = new Map(SPECIES.map((s) => [wordsOf(s.name).join(" "), s]));
const LONGEST = Math.max(...[...BY_WORDS.keys()].map((k) => k.split(" ").length));

/**
 * Trainers and energies are named after Pokémon now and then. They aren't one.
 * The type settles it where we know it; where we don't, these are the names.
 */
const NOT_A_POKEMON = new Set(["supporter", "trainer", "energy"]);
const NAMED_AFTER = /\b(spirit link|doll|rotom (dex|phone|bike)|drone rotom|eevee bag|rayquaza cap|ange floette|(root|claw|dome|helix|armor|skull|cover|plume|jaw|sail) fossil|old amber)\b/;

/** The Pokémon on a card: usually one, two or three on a Tag Team, none on a trainer. */
export function pokemonOn(name, cardType = null) {
  if (NOT_A_POKEMON.has(cardType)) return [];
  const words = wordsOf(name), found = [];
  if (!cardType && NAMED_AFTER.test(words.join(" "))) return [];
  for (let i = 0; i < words.length;) {
    let n = Math.min(LONGEST, words.length - i), hit = null;
    for (; n > 0; n--) if ((hit = BY_WORDS.get(words.slice(i, i + n).join(" ")))) break;
    if (hit && !found.includes(hit)) found.push(hit);
    i += hit ? n : 1;
  }
  return found;
}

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
