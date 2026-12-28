/**
 * Last Comp's sealed and Japanese pages.
 *
 *   node scripts/check-items.mjs      (or: npm run check)
 *
 * The prices here are Cardmarket's European averages. The two faults worth
 * catching are one of them passing for a UK sold price, and one of these
 * thousands of addresses costing a SoldComps request.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SEALED_TYPES, itemPath, itemSearch } from "../apps/public/lib/market/items.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, "apps/public", p), "utf8");
let failed = 0, ran = 0;
const ok = (name, cond) => { ran++; if (!cond) { failed++; console.error(`  ${name}`); } };
const eq = (name, got, want) => ok(`${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`, got === want);

/* -- where an item lives, and what we type into eBay for it --------------- */
const box = { id: 12, kind: "sealed", lang: "en", name: "Pokémon GO Elite Trainer Box", set: "Pokémon GO" };
const ja = { id: 34, kind: "card", lang: "ja", name: "Nidoran♀", number: "029/165", set: "Pokémon Card 151" };
const en = { id: 56, kind: "card", lang: "en", q: "Charizard 4/102 Base Set", name: "Charizard", number: "4/102", set: "Base Set" };
eq("a sealed product's page", itemPath(box), "/item/12-pokemon-go-elite-trainer-box");
eq("a Japanese card's page", itemPath(ja), "/item/34-nidoran-f");
eq("an English card keeps its own page", itemPath(en), "/card/Charizard%204%2F102%20Base%20Set");
eq("an English card nobody can search for still has one", itemPath({ ...en, q: null }), "/item/56-charizard");
ok("a very long name is cut", itemPath({ ...box, name: "Box ".repeat(80) }).length < 80);
eq("sealed search", itemSearch(box), "Pokemon Pokémon GO Elite Trainer Box");
eq("Japanese sealed says so", itemSearch({ ...box, lang: "ja", name: "151 Booster Box" }), "Pokemon 151 Booster Box Japanese");
eq("but only once", itemSearch({ ...box, lang: "ja", name: "Japanese 151 Booster Box" }), "Pokemon Japanese 151 Booster Box");
eq("a Japanese card says so instead of its set", itemSearch(ja), "Nidoran♀ 029/165 Japanese");
eq("a card with no number", itemSearch({ ...ja, number: null }), "Nidoran♀ Japanese");

/* -- the pages ------------------------------------------------------------ */
const shared = read("app/ItemPages.js");
const item = read("app/item/[slug]/page.js");
const pages = { "ItemPages.js": shared, "item page": item, "sealed page": read("app/sealed/page.js"), "japanese page": read("app/japanese/page.js") };
for (const [name, src] of Object.entries(pages)) {
  ok(`${name} can't spend a SoldComps request`, !/api\/price|fetchSoldComps|soldcomps|use-card|use-live|lib\/price|lib\/card-page/i.test(src.replace(/\/\*[\s\S]*?\*\//g, "")));
  ok(`${name} is drawn on the server`, !/^\s*["']use client/.test(src));
  ok(`${name} has no em dash`, !src.includes("—"));
}
ok("both lists name Cardmarket's average before any price", (shared.match(/lead: ".*Cardmarket’s European averages in pounds.*not UK sold prices/g) || []).length === 2);
ok("and again under them", /Cardmarket&rsquo;s European averages/.test(shared) && /aren&rsquo;t UK sold prices/.test(shared));
ok("the item page's price is labelled where it stands", /Cardmarket&rsquo;s European average<\/p>\s*<b className="block">/.test(item));
ok("and says it isn't a UK sold price", /This isn&rsquo;t\s+a UK sold price/.test(item));
ok("the item page discloses the affiliate link", item.indexOf("<AdNote>") > 0 && item.indexOf("<AdNote>") < item.indexOf("ebaySearchUrl(search"));
eq("both eBay links are tagged and marked", (item.match(/ebaySearchUrl\(search, \{ sold: (true|false), customId(?:: soldId)? \}\)\} target="_blank" rel=\{rel\}/g) || []).length, 2);
ok("an unknown item is a 404", /notFound\(\)/.test(item));
for (const type of Object.keys(SEALED_TYPES)) ok(`${type} has a name for one of them`, new RegExp(`["\\s]${type}"?: "`).test(shared));

/* -- the index: a canonical or a noindex, never both ---------------------- */
ok("the item page is not for the index", /index: false, follow: true/.test(item) && !/canonical/.test(item));
ok("a list with no figures yet is kept out of the index", /const plain = [^;]*&& !!\(await facetsOnce\(\)\)/.test(shared));
ok("a list picks one or the other", /plain \? \{ alternates: \{ canonical: path \} \} : \{ robots: \{ index: false, follow: true \} \}/.test(shared));
const sitemap = read("app/sitemap.js");
ok("the two lists are in the sitemap, the items aren't", /"\/sealed"/.test(sitemap) && /"\/japanese"/.test(sitemap) && !/\/item\//.test(sitemap));
ok("the privacy page names who serves the pictures", /TCGdex/.test(read("app/privacy/page.js")) && /TCGplayer/.test(read("app/privacy/page.js")));

if (failed) { console.error(`\nitems: ${failed} of ${ran} failed`); process.exit(1); }
console.log(`items: ${ran} cases hold.`);
