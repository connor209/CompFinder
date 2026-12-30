/**
 * Last Comp's /pokemon pages: which Pokémon a card is, above all.
 *
 *   node scripts/check-pokemon.mjs      (or: npm run check)
 *
 * The catalogue only has a name. A card on the wrong Pokémon's page is a wrong
 * answer to "how much are Mew cards worth" in the largest type on the screen,
 * so the refusals matter most. Every name here is a real card's, written the
 * way Cardmarket or TCGdex writes it.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MIN_FOR_INDEX, SPECIES, named, namePattern, neighbours, pokemonDirectives, pokemonIndex, pokemonInQuery, pokemonOn, searchPokemon, speciesBySlug
} from "../apps/public/lib/market/pokemon.js";
import { cleanSearchName } from "../packages/core/cardname.js";
import { publishedCards } from "../apps/public/lib/card-page.js";
import { withSex } from "./lib/post-items.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
let failed = 0, ran = 0;
const ok = (name, cond) => { ran++; if (!cond) { failed++; console.error(`  ${name}`); } };
const eq = (name, got, want) => ok(`${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`, JSON.stringify(got) === JSON.stringify(want));
const on = (name, type) => pokemonOn(name, type).map((s) => s.slug).join(" ");

/* -- the list -------------------------------------------------------------- */
ok("every Pokémon to generation nine is on it", SPECIES.length >= 1025);
ok("in Pokédex order with no gaps", SPECIES.every((s, i) => s.no === i + 1));
eq("no two share an address", new Set(SPECIES.map((s) => s.slug)).size, SPECIES.length);
// The one that proves the reading: every name finds itself and nothing else.
eq("each name is exactly its own Pokémon", SPECIES.filter((s) => on(s.name) !== s.slug).map((s) => s.name), []);
eq("and in capitals", SPECIES.filter((s) => on(s.name.toUpperCase()) !== s.slug).map((s) => s.name), []);

/* -- which Pokémon a card is ----------------------------------------------- */
for (const [name, want] of [
  // Names inside other names.
  ["Mew", "mew"], ["Mew ex", "mew"], ["Mewtwo", "mewtwo"], ["Mewtwo-EX", "mewtwo"], ["Mewtwo VSTAR", "mewtwo"], ["Ancient Mew", "mew"],
  ["Mewtwo & Mew GX", "mewtwo mew"], ["Porygon", "porygon"], ["Porygon2", "porygon2"], ["Porygon-Z", "porygon-z"], ["Porygon-Z LV.X", "porygon-z"], ["Porygon Z ex", "porygon-z"],
  ["Pidgeotto", "pidgeotto"], ["Pidgeot", "pidgeot"], ["Paras", "paras"], ["Parasect", "parasect"], ["Kabutops", "kabutops"], ["Klinklang", "klinklang"],
  // Two Pokémon that are one letter apart in the wild and a symbol apart here.
  ["Nidoran♂", "nidoran-m"], ["Nidoran ♀", "nidoran-f"], ["Nidoran [M] [Horn Hazard]", "nidoran-m"], ["Nidoran [F] [Fury Swipes | Call for Family]", "nidoran-f"],
  ["Team Rocket's Nidoran♀", "nidoran-f"], ["Nidoran", ""], ["Nidoran Lv.14", ""],
  // Punctuation, accents and spaces.
  ["Mr. Mime", "mr-mime"], ["Galarian Mr. Mime", "mr-mime"], ["Mr Mime ex", "mr-mime"], ["Mime Jr.", "mime-jr"], ["Galarian Mr. Rime", "mr-rime"],
  ["Farfetch'd", "farfetchd"], ["Farfetch’d", "farfetchd"], ["Galarian Farfetch'd", "farfetchd"], ["Galarian Sirfetch'd V", "sirfetchd"],
  ["Type: Null", "type-null"], ["Type:Null", "type-null"], ["Ho-Oh", "ho-oh"], ["Ho-oh", "ho-oh"], ["Ho-Oh LEGEND", "ho-oh"], ["Ethan's Ho-Oh ex", "ho-oh"],
  ["Jangmo-o", "jangmo-o"], ["Kommo-o GX", "kommo-o"], ["Chien-Pao ex", "chien-pao"], ["Flabébé", "flabebe"], ["Flabebe", "flabebe"], ["Tapu Koko ex", "tapu-koko"],
  // Paradox Pokémon are two ordinary words.
  ["Iron Hands ex", "iron-hands"], ["Iron Valiant", "iron-valiant"], ["Great Tusk ex", "great-tusk"], ["Roaring Moon ex", "roaring-moon"], ["Walking Wake", "walking-wake"],
  ["Iron Defender", ""], ["Great Ball", ""], ["Full Metal Lab", ""],
  // Owners, regions, forms and suffixes.
  ["Dark Gengar", "gengar"], ["Mega Gengar ex", "gengar"], ["M Gengar EX", "gengar"], ["Team Rocket's Mewtwo ex", "mewtwo"], ["Sabrina's Gengar", "gengar"],
  ["Alolan Raichu", "raichu"], ["Hisuian Zoroark VSTAR", "zoroark"], ["Paldean Clodsire ex", "clodsire"], ["N's Zoroark ex", "zoroark"], ["_____'s Mew", "mew"],
  ["White Kyurem-EX", "kyurem"], ["Dawn Wings Necrozma GX", "necrozma"], ["Teal Mask Ogerpon ex", "ogerpon"], ["Bloodmoon Ursaluna ex", "ursaluna"], ["Heat Rotom Lv.46 [Heat Shift | Warm Up]", "rotom"],
  ["Pikachu δ Delta Species", "pikachu"], ["Espeon ☆", "espeon"], ["Unown [L] [Laugh | Hidden Power]", "unown"], ["Alakazam E4 LV.X", "alakazam"], ["Special Delivery Charizard", "charizard"],
  // On more than one page.
  ["Gengar & Mimikyu GX", "gengar mimikyu"], ["Moltres & Zapdos & Articuno GX", "moltres zapdos articuno"], ["Raikou & Suicune LEGEND", "raikou suicune"], ["Reshiram & Charizard-GX", "reshiram charizard"],
  // An attack is not a Pokémon on the card.
  ["Ditto [Copy Mew]", "ditto"], ["Pikachu (Charizard Stamped)", "pikachu"],
  // Neither is anything else named after one.
  ["Slowpoke's Tail", ""], ["Clefairy Doll", ""], ["Snorlax Doll", ""], ["Gengar Spirit Link", ""], ["Rotom Dex", ""], ["Rotom Phone", ""], ["Drone Rotom", ""], ["Mega Rayquaza Cap", ""],
  ["Old Amber Aerodactyl", ""], ["Root Fossil Lileep", ""], ["Buried Fossil", ""],
  ["Rare Candy", ""], ["Pokémon Breeder", ""], ["Boss's Orders", ""], ["N", ""], ["Psychic Energy", ""], ["Erika's Invitation", ""], ["", ""], [null, ""], ["???", ""]
]) eq(`${name}`, on(name), want);
for (const type of ["trainer", "supporter", "energy"]) eq(`a ${type} is no Pokémon whatever it's called`, on("Gengar", type), "");
eq("a Pokémon with an odd name still is one", on("Pikachu Doll Costume", "pokemon"), "pikachu");
// Every attack-free name that reaches the table has been through this.
eq("Cardmarket's jammed Mega", on(cleanSearchName("MGardevoir EX [Brilliant Arrow]", "pokemon")), "gardevoir");

/* -- a Nidoran keeps its sex ----------------------------------------------- */
for (const [raw, want] of [["Nidoran [M] [Horn Hazard]", "Nidoran♂"], ["Nidoran [F] [Poison Sting | e-card]", "Nidoran♀"], ["Nidoran ♀ [Scratch | Bite]", "Nidoran♀"],
  ["Giovanni's Nidoran [F] [Horn Thrust | Double-edge]", "Giovanni's Nidoran♀"], ["Nidoran [Mega Punch]", "Nidoran"], ["Unown [M] [Hidden Power]", "Unown"], ["Nidorina [Fury Swipes]", "Nidorina"]]) {
  eq(`${raw}`, withSex(cleanSearchName(raw, "pokemon").replace(/\s*[♂♀]/, ""), raw), want);
}
eq("one that has it is left alone", withSex("Nidoran ♂", "Nidoran [M]"), "Nidoran ♂");
eq("and no catalogue row changes nothing", withSex("Nidoran", undefined), "Nidoran");

/* -- from a card page ------------------------------------------------------ */
const inQuery = (q) => pokemonInQuery(q).map((s) => s.slug).join(" ");
for (const [q, want] of [
  ["Gengar VMAX 271 Fusion Strike", "gengar"], ["Gengar & Mimikyu GX 165/181 Team Up", "gengar mimikyu"], ["PSA 10 Umbreon VMAX 215/203 Evolving Skies", "umbreon"],
  ["Rayquaza 22/107 Deoxys", "rayquaza"], ["Porygon2 12/100 Great Encounters", "porygon2"], ["Mew 151", "mew"], ["Pikachu SWSH020", "pikachu"], ["Charizard TG03/TG30", "charizard"],
  ["Lucario Lv.30 6/123 Mysterious Treasures", "lucario"], ["Rare Candy 105 Deoxys", ""], ["Clefairy Doll 70/102 Base Set", ""], ["gengar", "gengar"], ["", ""]
]) eq(`the page for "${q}"`, inQuery(q), want);
const cards = publishedCards();
ok("nearly every card we publish links to its Pokémon", cards.filter((c) => pokemonOn(c.name).length).length > cards.length * 0.85);
eq("reading the address agrees with reading the card", cards.filter((c) => c.number && inQuery(c.q) !== on(c.name)).map((c) => c.q), []);

/* -- asking the database --------------------------------------------------- */
const like = (pattern, name) => new RegExp(`^${pattern.split("%").map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`, "is").test(name);
for (const [slug, names] of [["farfetchd", ["Farfetch'd", "Galarian Farfetch’d"]], ["flabebe", ["Flabébé"]], ["type-null", ["Type: Null", "Type:Null"]], ["mr-mime", ["Mr. Mime", "Mr Mime ex"]], ["ho-oh", ["Ho-Oh ex", "Ho-oh"]], ["nidoran-f", ["Nidoran ♀", "Nidoran♀"]]]) {
  for (const name of names) ok(`the net for ${slug} catches ${name}`, like(namePattern(speciesBySlug(slug)), name));
}
ok("no net is wide open", SPECIES.every((s) => namePattern(s).replace(/%/g, "").length >= 3));

/* -- the index ------------------------------------------------------------- */
const row = (name, pence, more) => ({ kind: "card", lang: "en", name, pence, card_type: "pokemon", image: `${name}.jpg`, ...more });
const built = pokemonIndex([
  row("Mewtwo", 900), row("Mew", 500, { image: null }), row("Mew ex", 200), row("Mew", 100, { lang: "ja" }), row("Mewtwo & Mew GX", 300),
  row("Gengar", 9999, { card_type: "trainer" }), row("Gengar Box", 9999, { kind: "sealed", card_type: null }), row("Bulbasaur", 0), row("Nidoran", 50)
]);
eq("counts by language, a Tag Team twice, trainers, sealed and unpriced never", built, [
  { slug: "mewtwo", en: 2, ja: 0, pence: 900, image: "Mewtwo.jpg" }, { slug: "mew", en: 3, ja: 1, pence: 500, image: "Mewtwo & Mew GX.jpg" }
]);
eq("names go back on, and a slug we don't know is dropped", named([...built, { slug: "missingno", en: 1 }]).map((p) => p.name), ["Mewtwo", "Mew"]);
eq("no index is an empty one", named(null), []);

const all = SPECIES.map((s) => ({ ...s, en: 1, ja: 0, pence: 1 }));
const linked = new Map(all.map((p) => [p.slug, 0]));
for (const p of all) for (const n of neighbours(all, p.slug)) linked.set(n.slug, linked.get(n.slug) + 1);
ok("every page is linked to from six others", [...linked.values()].every((n) => n === 6));
eq("the first wraps to the last", neighbours(all, "bulbasaur").map((p) => p.no), [SPECIES.length - 2, SPECIES.length - 1, SPECIES.length, 2, 3, 4]);
eq("a short list never links to itself or twice", neighbours(all.slice(0, 3), "ivysaur").map((p) => p.no).sort(), [1, 3]);
eq("a list of one has no neighbours", neighbours(all.slice(0, 1), "bulbasaur"), []);
eq("nor has a stranger", neighbours(all, "missingno"), []);

const find = (q) => searchPokemon(all, q).map((p) => p.slug);
eq("typing mew puts Mew first", find("mew").slice(0, 2), ["mew", "mewtwo"]);
for (const [q, want] of [["mr mime", "mr-mime"], ["farfetchd", "farfetchd"], ["ho oh", "ho-oh"], ["type null", "type-null"], ["dark gengar", "gengar"], ["flabebe", "flabebe"], ["nidoran♀", "nidoran-f"]]) eq(`typing ${q}`, find(q)[0], want);
eq("typing half of one", find("charizar"), ["charizard"]);
eq("typing nonsense", find("zzzz"), []);
eq("typing nothing is everything", find(" ").length, all.length);

/* -- a canonical or a noindex, never both ---------------------------------- */
for (const count of [0, 1, MIN_FOR_INDEX - 1, MIN_FOR_INDEX, 300]) for (const plain of [true, false]) {
  const d = pokemonDirectives("/pokemon/gengar", { count, plain });
  ok(`${count} cards, ${plain ? "plain" : "filtered"}: one or the other`, !!d.alternates !== !!d.robots);
  eq(`${count} cards, ${plain ? "plain" : "filtered"}`, !!d.alternates, plain && count >= MIN_FOR_INDEX);
}

/* -- the pages ------------------------------------------------------------- */
const APP = "apps/public/app/pokemon/";
const page = read(`${APP}[slug]/page.js`), list = read(`${APP}page.js`), cached = read(`${APP}cached.js`), parts = read(`${APP}parts.js`), sitemap = read("apps/public/app/sitemap.js");
for (const [name, src] of Object.entries({ page, list, cached, parts })) {
  ok(`${name} can't spend a SoldComps request`, !/api\/price|soldcomps|use-card|use-live|lib\/price|lib\/card-page/i.test(src.replace(/\/\*[\s\S]*?\*\//g, "")));
  ok(`${name} is drawn on the server`, !/^\s*["']use client/.test(src));
  ok(`${name} has no em dash`, !src.includes("—"));
  ok(`${name} writes no eBay link of its own`, !/ebay\.(co\.uk|com)|ebaySearchUrl/.test(src));
}
for (const [name, src] of Object.entries({ page, list })) ok(`${name} says whose prices they are above them, and Cardmarket's behind the i`, /European averages, not UK sold prices\.\s*<\/PageHead>/.test(src) && /info=\{[\s\S]*Cardmarket&rsquo;s averages/.test(src));
ok("a Pokémon we don't know, or with nothing priced, is a 404", /if \(!species \|\| cards\?\.length === 0\) notFound\(\)/.test(page));
ok("the page takes its directives from the one place", /pokemonDirectives\(/.test(page) && !/canonical/.test(page));
ok("so does the sitemap", /pokemonDirectives\(/.test(sitemap));
ok("the index picks one or the other", /plain \? \{ alternates: \{ canonical: "\/pokemon" \} \} : \{ robots: \{ index: false, follow: true \} \}/.test(list));
ok("a failed read is never remembered", (cached.match(/must\(await/g) || []).length === 3);
ok("card pages only link where there is a page", /slugs\?\.includes/.test(cached) && /pokemonLinks\(/.test(read("apps/public/app/card/[q]/page.js")) && /pokemonLinks\(/.test(read("apps/public/app/item/[slug]/page.js")));
for (const file of ["apps/public/app/card/[q]/CardScreen.js", "apps/public/app/SiteNav.js"]) ok(`${file} doesn't send the species list to the browser`, !/market\/(pokemon|species)/.test(read(file)));

if (failed) { console.error(`\npokemon: ${failed} of ${ran} failed`); process.exit(1); }
console.log(`pokemon: ${ran} cases hold.`);
