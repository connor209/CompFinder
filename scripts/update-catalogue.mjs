/**
 * Adds the Pokémon cards Cardmarket has and our catalogue doesn't.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { makeRest } from "./lib/rest.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const { keyset } = makeRest(url, key);
const out = process.env.CATALOGUE_REPORT || "catalogue-report";
mkdirSync(out, { recursive: true });
const rows = await keyset("card_catalog", "cardmarket_id,name,collector_number,rarity,expansion,expansion_code,category,image_small,image_source,scryfall_id,tcgplayer_id", "game=eq.pokemon");
writeFileSync(join(out, "catalogue.json"), JSON.stringify(rows));
console.log(`${rows.length} rows`);
