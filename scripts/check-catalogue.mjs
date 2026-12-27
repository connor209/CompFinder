/**
 * New cards for the catalogue: which number, which set, and when to refuse.
 *
 *   node scripts/check-catalogue.mjs      (or: npm run check)
 *
 * A wrong number is one card priced as another, so most of this is refusals.
 * Names, ids and numbers are real, off 30th Celebration and its neighbours.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { languageOf } from "../apps/public/lib/resolve.js";
import { indexProducts } from "./lib/post-items.mjs";
import { catalogueName, notACard, numberCards, placeHeldSet, placeNewSet, rarityOf, sameKey, worthReading } from "./lib/new-cards.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0, ran = 0;
const eq = (name, got, want) => { ran++; if (JSON.stringify(got) !== JSON.stringify(want)) { failed++; console.error(`  ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); } };
const theirs = (...xs) => xs.map(([name, number, rarity = "Common", part = 0]) => ({ name, number, rarity, part, image: "x", sealed: false }));
const ours = (...xs) => xs.map(([id, name]) => ({ id, name, added: "2026-09-10 08:33:00" }));
const numbers = (r) => Object.fromEntries([...r.found].map(([id, f]) => [id, f.number]));

/* -- names ---------------------------------------------------------------- */
eq("attacks come off", catalogueName("Mew ex [Memory Helix | Teleportation Burst]"), "Mew ex");
eq("an energy keeps its type", catalogueName("Magnetic [M] Energy"), "Magnetic [M] Energy");
eq("a Nidoran keeps its sex", catalogueName("Nidoran [F] [Growl | Headbutt]"), "Nidoran ♀");
eq("and matches theirs", sameKey("Nidoran [F] [Growl]") === sameKey("Nidoran F"), true);
eq("but not the other one", sameKey("Nidoran [F] [Growl]") === sameKey("Nidoran M"), false);
eq("energy spelt two ways", sameKey("Growing [G] Energy") === sameKey("Growing G Energy") && sameKey("Growing [G] Energy") === sameKey("Growing Grass Energy"), true);
eq("accents", sameKey("Pokégear 3.0"), sameKey("Pokegear 3.0"));
eq("Mew ex isn't Mew", sameKey("Mew ex") === sameKey("Mew"), false);
eq("an online code isn't a card", notACard("Delta Reign Live Code Card: Booster"), true);

/* -- numbers -------------------------------------------------------------- */
const list = theirs(["Exeggcute", "001/128"], ["Mega Darkrai ex - 050/128", "050/128"], ["Zweilous", "098/128"], ["Mega Darkrai ex - 101/128", "101/128"], ["Mega Darkrai ex - 116/128", "116/128"], ["Zacian", "120/128"]);
eq("three of a name go in id order", numbers(numberCards(ours([1, "Exeggcute [Hypnosis]"], [5, "Mega Darkrai ex [x | y]"], [6, "Zweilous [x | y]"], [7, "Mega Darkrai ex [x | y]"], [8, "Mega Darkrai ex [x | y]"]), list)), { 1: "001", 5: "050", 6: "098", 7: "101", 8: "116" });
eq("a different count is left alone", numbers(numberCards(ours([5, "Mega Darkrai ex [x | y]"], [7, "Mega Darkrai ex [x | y]"]), list)), {});
eq("a number we hold is taken", numbers(numberCards(ours([7, "Mega Darkrai ex [x | y]"], [8, "Mega Darkrai ex [x | y]"]), list, [{ name: "Mega Darkrai ex", collector_number: "050" }])), { 7: "101", 8: "116" });
eq("a name they don't have", numberCards(ours([9, "Lugia [x]"]), list).left[0].why, "not in TCGplayer's list of the set");
eq("promos go in in any order", numbers(numberCards(ours([1, "Exeggcute"], [5, "Mega Darkrai ex"], [7, "Mega Darkrai ex"], [8, "Mega Darkrai ex"]), list, [], { ordered: false })), { 1: "001" });
// 30th Celebration's Mewtwo ex: 157 was added before 151.
eq("two copies out of place and none is numbered", numbers(numberCards(ours([1, "A"], [2, "Mewtwo ex"], [3, "B"], [4, "C"], [5, "D"], [6, "Mewtwo ex"], [7, "E"], [8, "Mewtwo ex"]), theirs(["A", "064"], ["Mewtwo ex", "065"], ["B", "149"], ["Mewtwo ex", "151"], ["C", "155"], ["D", "156"], ["Mewtwo ex", "152"], ["E", "150"])))[2], undefined);
// 2026-12-27: refused one run, then numbered the wrong way round the next, once the cards beside them were held.
const late = theirs(["Mewtwo ex", "151"], ["Sylveon ex", "153"], ["Jirachi ex", "155"], ["Salamence ex", "156"], ["Mewtwo ex", "157"], ["Lugia", "149/147", "x", 1]), lateHeld = [[1, "Sylveon ex", "153"], [2, "Jirachi ex", "155"], [3, "Salamence ex", "156"], [6, "Lugia", "149"]].map(([cardmarket_id, name, collector_number]) => ({ cardmarket_id, name, collector_number }));
eq("cards we hold still give a wrong order away", numbers(numberCards(ours([4, "Mewtwo ex [x | y]"], [9, "Mewtwo ex [x | y]"]), late, lateHeld)), {});
eq("one copy out of place is settled by the rest", numbers(numberCards(ours([1, "A"], [2, "Kommo-o"], [3, "B"], [4, "C"], [9, "Kommo-o"]), theirs(["A", "110"], ["Kommo-o", "112"], ["B", "150"], ["C", "157"], ["Kommo-o", "143"]))), { 1: "110", 2: "112", 3: "150", 4: "157", 9: "143" });
eq("a pattern sold apart", numbers(numberCards(ours([1, "Geodude"], [2, "Geodude"]), theirs(["Geodude", "074/165"], ["Geodude (Master Ball Pattern)", "074/165"]))), {});
eq("a split-off set comes after the main one", numbers(numberCards(ours([1, "Pikachu"], [2, "Zacian"], [3, "Pikachu"]), theirs(["Pikachu", "058/102", "x", 1], ["Pikachu", "119/128"], ["Zacian", "120/128"]))), { 1: "119", 2: "120", 3: "058" });
eq("no number, no card", numbers(numberCards(ours([1, "Grass Energy"]), theirs(["Grass Energy", "GRA"]))), {});

const rgb = theirs(["Zoroark ex", "010/128"], ["Mew", "065/128"], ["Gengar", "094/102", "x", 1], ["Mew", "R/RGB", "RGB Rare", 99], ["Mew", "G/RGB", "RGB Rare", 99], ["Mew", "B/RGB", "RGB Rare", 99]);
eq("the red, green and blue Mews, in Cardmarket's order", numbers(numberCards(ours([1, "Zoroark ex [x | y]"], [907672, "Mew [Psychic | 30C]"], [907953, "Gengar"], [909509, "Mew [Psychic | 30C]"], [909510, "Mew [Psychic | 30C]"], [909511, "Mew [Psychic | 30C]"]), rgb)),
  { 1: "010", 907672: "065", 907953: "094", 909509: "R/RGB", 909510: "G/RGB", 909511: "B/RGB" });

/* -- rarity --------------------------------------------------------------- */
const deck = { lang: "ja", expansion: "Some Deck", theirs: theirs(["A", "1", "None"]) }, booster = { lang: "ja", expansion: "30th Celebration JP", theirs: theirs(["A", "1", "None"], ["B", "2", "Art Rare"]) };
eq("a deck's cards are fixed", rarityOf("None", deck), "Fixed");
eq("a booster set's gap stays a gap", rarityOf("None", booster), null);
eq("Japan's super rare", rarityOf("Super Rare", booster), "Ultra Rare");
eq("ultra rare in Japan and here", [rarityOf("Ultra Rare", booster), rarityOf("Ultra Rare", { lang: "en", expansion: "Delta Reign" })], ["Secret Rare", "Ultra Rare"]);
eq("one we have no word for", rarityOf("Futuristic Rare", booster), null);
eq("a promo", rarityOf("Common", { lang: "en", expansion: "MEP Black Star Promos" }), "Promo");

/* -- sets ----------------------------------------------------------------- */
const NAMES = ["Exeggcute", "Volbeat", "Illumise", "Tropius", "Cherubi", "Cherrim", "Vivillon", "Vulpix", "Moltres", "Ho-Oh"];
const cards = theirs(...NAMES.map((n, i) => [n, `00${i + 1}/128`]));
const group = (id, lang, name, code, released) => ({ id, lang, name, code, released, products: cards, index: indexProducts(cards) });
const groups = [group(1, "en", "ME: 30th Celebration", "30C", "2026-09-16"), group(2, "ja", "M6a: MEGA Expansion 30th Celebration", "m6a", "2026-09-16")];
const none = { names: new Map(), codes: new Set() };
const exp = (sealed, added = "2026-09-10 08:33:00") => ({ id: 1, sealed, cards: NAMES.map((name, i) => ({ id: i, name: `${name} [x | y]`, added })) });
const place = (...a) => { const s = placeNewSet(...a); return s.why ? "refused" : `${s.expansion} ${s.code} ${s.lang}`; };
eq("the English set", place(exp(["30th Celebration Booster", "30th Celebration Booster Bundle"]), groups, none), "30th Celebration 30C en");
eq("the Japanese one keeps its JP", place(exp(["30th Celebration JP Booster", "30th Celebration JP Booster Box"]), groups, none), "30th Celebration JP m6a ja");
eq("the Chinese one is refused", place(exp(["30th Celebration Simplified Chinese Booster"]), groups, none), "refused");
eq("the Thai one is refused", place(exp(["30th Celebration Indonesian & Thai Booster"]), groups, none), "refused");
eq("a reprint years later is refused", place(exp(["30th Celebration Booster"], "2029-01-01 00:00:00"), groups, none), "refused");
eq("a name we hold already is refused", place(exp(["30th Celebration Booster"]), groups, { names: new Map([["30th Celebration", "English"]]), codes: new Set() }), "refused");
eq("a code we hold already is refused", place(exp(["30th Celebration Booster"]), groups, { names: new Map(), codes: new Set(["30C"]) }), "refused");
const promos = theirs(...NAMES.map((n, i) => [n, `SWSH00${i + 1}`]));
eq("a promo's number is written our way", placeHeldSet({ held: NAMES.slice(0, 9).map((name, i) => ({ name, expansion: "SWSH Black Star Promos", expansion_code: "SWSH", collector_number: `00${i + 1}` })) },
  [{ ...groups[0], name: "SWSH: Sword & Shield Promo Cards", code: "SWSH", products: promos, index: indexProducts(promos) }]).theirs?.[0].number, "001");
eq("additionals carry other sets' numbers", !!placeHeldSet({ held: [{ name: "Zarude", expansion: "Pitch Black: Additionals", expansion_code: "xPBL", collector_number: "056" }] }, groups).why, true);
eq("only the sets that could be it are downloaded", worthReading([...groups, { ...groups[0], id: 9, name: "SV: Black Bolt", released: "2025-07-18" }], [{ ...exp(["30th Celebration Booster"]), held: [] }]).map((g) => g.id), [1, 2]);
eq("30C is English", languageOf({ expansion: "30th Celebration", expansion_code: "30C" }), "English");

/* -- the job ---------------------------------------------------------------- */
const job = readFileSync(join(ROOT, "scripts/update-catalogue.mjs"), "utf8"), flow = readFileSync(join(ROOT, ".github/workflows/market.yml"), "utf8");
eq("a card we hold is never written over", /ignore-duplicates/.test(job) && !/merge-duplicates|"PATCH"|"DELETE"|remove\(/.test(job), true);
eq("a short read adds nothing", job.indexOf("held.length < LEAST") > 0 && job.indexOf("held.length < LEAST") < job.indexOf('method: "POST"'), true);
eq("a dry run stops before the write", job.indexOf("if (dry)") > 0 && job.indexOf("if (dry)") < job.indexOf('method: "POST"'), true);
eq("it runs before the market pages, and can't stop them", flow.indexOf("- name: New cards") < flow.indexOf("- name: Build\n") && /name: New cards[\s\S]{0,200}continue-on-error: true/.test(flow), true);

if (failed) { console.error(`\ncheck-catalogue: ${failed} of ${ran} failed`); process.exit(1); }
console.log(`check-catalogue: ${ran} ok`);
