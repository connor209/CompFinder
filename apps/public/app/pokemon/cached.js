import { unstable_cache } from "next/cache";
import { loadPokemonCards, loadPokemonIndex } from "@/lib/market/items";
import { speciesBySlug } from "@/lib/market/pokemon";

/**
 * The two reads behind these pages, kept for an hour: the prices only change
 * once a day. A failed read throws inside the cache, so "nothing" is never the
 * thing remembered, and comes out here as null.
 */
const HOUR = { revalidate: 3600, tags: ["market"] };
const must = (v) => { if (v == null) throw new Error("no answer"); return v; };

const readIndex = unstable_cache(async () => must(await loadPokemonIndex()), ["pokemon-index"], HOUR);
// The bare addresses, for card pages: they only ask which ones exist.
const readSlugs = unstable_cache(async () => must(await loadPokemonIndex()).list.map((p) => p.slug), ["pokemon-slugs"], HOUR);
const readCards = unstable_cache(async (slug) => must(await loadPokemonCards(speciesBySlug(slug))), ["pokemon-cards"], HOUR);

const orNull = async (read) => { try { return await read; } catch { return null; } };
export const pokemonList = () => orNull(readIndex());
export const pokemonCards = (slug) => orNull(readCards(slug));

/** Links from a card to its Pokémon's page, only where there is one to go to. */
export async function pokemonLinks(found) {
  if (!found.length) return [];
  const slugs = await orNull(readSlugs());
  return found.filter((s) => slugs?.includes(s.slug)).map(({ slug, name }) => ({ slug, name }));
}
