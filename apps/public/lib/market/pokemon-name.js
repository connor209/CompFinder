/**
 * Which Pokémon a card's name is. Apart from pokemon.js because the daily posts'
 * jobs read it too, and some of them run with nothing installed: import no
 * package here. Server only, like the list.
 */
import LIST from "./species.js";
import { slugify } from "../slug.js";

/** Every Pokémon in National Pokédex order: { no, name, slug, gen }. */
export const SPECIES = LIST.map(([no, name, gen]) => ({ no, name, slug: slugify(name), gen }));
const BY_SLUG = new Map(SPECIES.map((s) => [s.slug, s]));
export const speciesBySlug = (slug) => BY_SLUG.get(slug) || null;

/**
 * A name as plain words. Cardmarket writes the attacks in square brackets and
 * the sex of a Nidoran the same way, so the second is read before the first
 * goes. Apostrophes close up, which is what keeps "Slowpoke's Tail" from being
 * a Slowpoke and lets "Farfetch’d" match however it was typed.
 */
export function wordsOf(text) {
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
