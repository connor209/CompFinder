/**
 * Which card an address is for, read off the catalogue before the page is sent.
 *
 * Links to a card carry its name, number and set, so nothing has to be guessed:
 * the row whose own address this is, or nobody. That puts the picture and the
 * name on the page while eBay is still being searched. Working it out in the
 * browser instead meant one failed request priced the bare words with no
 * picture, on a card we hold one for (Oddish 001, Lost Origin).
 *
 * Reads the catalogue only, so a crawler costs nothing. Throws when it can't be
 * read; that isn't "no such card".
 */
import { cardFromRow, normaliseQuery } from "./card-query.js";
import { stripAsk } from "./grade-ask.js";
import { parseQuery } from "./resolve.js";
import { cardsOfSet } from "./set-cards.js";
import { createPublicClient } from "./supabase.js";
import { splitVariant } from "./variants.js";

const COLUMNS = "cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game,image_small";

/** The set and number an address names, or null when it doesn't name both. */
export function namesCard(query) {
  const { base } = splitVariant(stripAsk(query)), p = parseQuery(base);
  return p.name && p.number && p.setHint ? { base, number: p.number, set: p.setHint } : null;
}

/** The one card in `rows` whose own address this is. Its ordinary copy, with a picture off any of them. */
export function pickKnown(rows, base) {
  const want = normaliseQuery(base), hit = cardsOfSet(rows).find((c) => normaliseQuery(c.q) === want);
  return hit ? { ...cardFromRow(rows.find((r) => Number(r.cardmarket_id) === hit.id)), image: hit.image } : null;
}

export async function knownCard(query) {
  const at = namesCard(query);
  if (!at) return null;
  const { data, error } = await createPublicClient().from("card_catalog").select(COLUMNS).eq("game", "pokemon").eq("expansion", at.set)
    .ilike("collector_number", `%${at.number}%`).order("cardmarket_id").limit(200);
  if (error) throw new Error(`known card: ${error.message}`);
  return pickKnown(data || [], at.base);
}
