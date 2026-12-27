/**
 * What goes in a Last Comp post: which sealed products, in which language, at
 * what price, and above all which picture.
 *
 *   node scripts/check-postitems.mjs      (or: npm run check)
 *
 * Names and prices are real, from Cardmarket's and TCGplayer's lists of
 * 26 Dec 2026. The refusals matter most: a wrong picture goes out under our
 * name on somebody's phone.
 */
import { readFileSync } from "node:fs";
import {
  sealedType, sealedLang, setFromSealed, sealedName, guidePrice, sealedMove, cardType, variantOf, cardBase,
  indexProducts, matchProduct, matchGroup, matchSealed, spellOut, setKey, numberOf, arrangeGroups, findProduct
} from "./lib/post-items.mjs";
import { SEALED_TYPES, CARD_TYPES } from "../apps/public/lib/market/items.js";

let failed = 0, ran = 0;
const eq = (name, got, want) => { ran++; if (JSON.stringify(got) !== JSON.stringify(want)) { failed++; console.error(`  ${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); } };

/* -- what a sealed product is ---------------------------------------------- */
for (const [name, category, want] of [
  ["White Flare Elite Trainer Box", 1016, "elite-trainer-box"],
  ["White Flare 10 Elite Trainer Box Case", 1016, null],
  ["Evolving Skies 6 Booster Box Case", 53, null],
  ["Perfect Order 24 Sleeved Booster Case", 53, null],
  ["Destined Rivals Booster Bundle", 53, "booster-bundle"],
  ["White Flare Booster Bundle Display", 53, null],
  ["Trick or Trade 2024 BOOster Bundle", 53, "other"],
  ["Mega Evolution Booster Box", 53, "booster-box"],
  ["Evolving Skies Booster", 52, "booster"],
  ["Evolving Skies Fun Pack (3 Cards)", 52, "other"],
  ["Ultra Prism Dollar Tree Booster (3 Cards)", 52, "other"],
  ["Galar Power Mini Tins: Dragapult Empty Tin", 1014, null],
  ["Empty Luxury Ball Tin", 1014, null],
  ["151: Mini Tin Display", 1014, null],
  ["Paldean Fates: Iron Treads ex Tin", 1014, "tin"],
  ["Detective Pikachu: Pikachu Case File", 1015, "box-set"],
  ["Korean Terastal Festival ex Playmat Set", 1015, null],
  ["Roaring Skies: Storm Rider Theme Deck", 54, "deck"],
  ["Surging Sparks: Chandelure Premium Checklane Blister", 1083, "blister"],
  ["Chansey Coin (Original Starter Deck)", 1017, null]
]) {
  const got = sealedType(name, category);
  eq(`type of ${name}`, got, want);
  if (got && !SEALED_TYPES[got]) eq(`${got} is a type the Studio knows`, false, true);
}

/* -- cards both sides file differently ---------------------------------------- */
for (const [n, code, key] of [["FST 157", "FST", "157"], ["BS 4", "BS", "4"], ["119a", null, "119a"], ["055a/111", null, "55a"], ["001P", null, "1p"], ["XM-28", null, "!"], ["?/28", null, "?"], ["A-28", null, "a"], ["TG05/TG30", null, "tg5"], ["007/048", null, "7"]])
  eq(`number ${n}`, numberOf(n), { code, key });
{
  const group = (id, lang, name, code, cards) => { const products = cards.map(([n, number, image = `${id}-${number}`], i) => ({ id: `${id}-${i}`, name: n, number, image, sealed: false })); return { id, lang, name, code, released: null, products, index: indexProducts(products) }; };
  const groups = arrangeGroups([
    group("fst", "en", "SWSH08: Fusion Strike", "FST", [["Gengar VMAX - 157/264", "157/264"]]),
    group("evs", "en", "SWSH07: Evolving Skies", "EVS", [["Umbreon VMAX - 095/203", "095/203"]]),
    group("pp", "en", "Prize Pack Series Cards", "", [["Gengar VMAX - 157/264", "157/264"], ["Umbreon VMAX - 095/203", "095/203"], ["Nest Ball - 181/198", "181/198"], ["Nest Ball - 181/198 (Cosmos Holo)", "181/198"]]),
    group("wc", "en", "World Championship Decks", "", [["Tropical Beach - 2013 (Ian Whiton)", "BW50"], ["Tropical Beach - 2013 (Clement Lamberton)", "BW50"], ["Mew EX - 2014 (Haruto Kobayashi)", "46/124"]]),
    group("sh", "en", "Shining Fates", "SHF", [["Yanma", "001/072"]]),
    group("sv", "en", "Shining Fates: Shiny Vault", "SHFSV", [["Charizard VMAX", "SV107/SV122"], ["Suicune", "SV022/SV122"], ["Yamper", "SV039/SV122"]]),
    group("alt", "en", "Alternate Art Promos", "PR", [["Cynthia - 119a/156", "119a/156"]]),
    group("gb", "ja", "Gift Box Mew - Lucario (Pokemon Star)", "", [["Pikachu Star", "001/002"], ["Mewtwo Star", "002/002"]]),
    group("gm", "ja", "Gift Box Mew - Lucario (Mew Quarter Deck)", "", [["Electrike", "001/015"]]),
    group("br", "ja", "XY7: Bandit Ring", "", [["Mega Rayquaza EX", "095/081"], ["Rayquaza EX", "061/081"]])
  ]);
  const find = (lang, name, cards, number, cardName) => {
    const set = { lang, name, cards: cards.map(([n, c]) => ({ name: n, number: c })) };
    set.match = matchGroup(set, groups);
    return findProduct({ number, name: cardName }, set, groups).product?.image || null;
  };
  const pps = [["Gengar VMAX", "FST 157"], ["Umbreon VMAX", "EVS 095"]];
  eq("a Prize Pack card is the stamped one, not the set's own", find("en", "Play! Pokémon Prize Pack Series Two", pps, "FST 157", "Gengar VMAX"), "pp-157/264");
  eq("the set in front of the number has to agree", find("en", "Play! Pokémon Prize Pack Series Two", pps, "EVS 157", "Gengar VMAX"), null);
  eq("a plain Nest Ball isn't the cosmos one", find("en", "Play! Pokémon Prize Pack Series Two", [["Nest Ball", "SVI 181"]], "SVI 181", "Nest Ball"), "pp-181/198");
  eq("a World Championship card, whoever's deck", find("en", "WCD 2013", [["Tropical Beach", "BW 50"]], "BW 50", "Tropical Beach"), "wc-BW50");
  eq("but never another year's", find("en", "WCD 2013", [["Tropical Beach", "BW 50"]], "DRX 046", "Mew EX"), null);
  const shf = [["Yanma", "001"], ["Charizard VMAX", "SV107"], ["Suicune", "SV22"], ["Yamper", "SV39"]];
  eq("a vault bigger than its set doesn't hide the set", find("en", "Shining Fates", shf, "SV107", "Charizard VMAX"), "sv-SV107/SV122");
  eq("119a is the alternate art", find("en", "Ultra Prism", [["Cynthia", "119a"]], "119a", "Cynthia"), "alt-119a/156");
  eq("and 119 isn't", find("en", "Ultra Prism", [["Cynthia", "119"]], "119", "Cynthia"), null);
  const gb = [["Pikachu ☆", "001P"], ["Mewtwo ☆", "002P"], ["Electrike", "001M"]];
  eq("a box they file as five sets", find("ja", "Gift Box Mew • Lucario", gb, "001P", "Pikachu ☆"), "gb-001/002");
  eq("with each deck's numbers its own", find("ja", "Gift Box Mew • Lucario", gb, "001M", "Electrike"), "gm-001/015");
  const br = [["MRayquaza EX", "095"], ["Rayquaza EX", "061"]];
  eq("MRayquaza is Mega Rayquaza", find("ja", "Bandit Ring", br, "095", "MRayquaza EX"), "br-095/081");
  eq("and Rayquaza isn't", find("ja", "Bandit Ring", br, "095", "Rayquaza EX"), null);
}
eq("Mr. Mime isn't a Mega", cardBase("Mr. Mime"), "Mr. Mime");
eq("nor is Mewtwo", cardBase("Mewtwo EX"), "Mewtwo EX");

/* -- which language ---------------------------------------------------------- */
for (const [name, want] of [
  ["White Flare JP Booster Box", "ja"], ["White Flare Booster Box", null],
  ["CSV10.6C: White Flare S-Ch Booster", "other"], ["CSM2cC: Shining Synergy - Summon Booster Box", "other"], ["151C: Collect 151 Journey Booster", "other"],
  ["Mega Evolution ID/TH Booster Box", "other"], ["30th Celebration Indonesian & Thai Booster", "other"],
  ["Korean Terastal Festival ex Binder Set", "other"], ["McDonald's Collection 2018 FR Booster", "other"],
  ["Mario Pikachu Special Box", "ja"], ["Pokémon Card 151 Booster Box", "ja"], ["151 Booster", null], ["Pokémon Center Yokohama Special Box", "ja"],
  ['WCD 2025: Yuya Okita ""JP Raging Bolt""', "en"], ["Celebrations Elite Trainer Box", null], ["Charizard ex Premium Collection", null]
]) eq(`language of ${name}`, sealedLang(name), want);
eq("JP comes off the name", sealedName("White Flare JP Booster Box"), "White Flare Booster Box");
eq("a set read off its boxes", setFromSealed(["Pokémon Card 151 Booster", "Pokémon Card 151 Booster Box", "Pokémon Card 151 Booster Box Case", "Card Illustration Figure Collection"]), "Pokémon Card 151");
eq("coins don't outvote the booster", setFromSealed(["Terastal Festival ex Booster", ...Array(9).fill("Pokémon Coin Collection Vol.5: Eevee Coin")]), "Terastal Festival ex");

/* -- prices ------------------------------------------------------------------ */
const price = (row, spread) => guidePrice(row, spread).eur;
eq("a sealed trend its asking prices agree with", price({ avg: 446.84, low: 390, trend: 462.32 }, 4), 462.32);
eq("Gym Challenge box: trend 7,975, cheapest 40,000", price({ avg: 9000, low: 40000, trend: 7975 }, 4), null);
eq("Team Up box: trend 4,951, cheapest 200", price({ avg: 4000, low: 200, trend: 4951.64 }, 4), null);
eq("Call of Legends half box: one seller's ask", price({ avg: 31500, low: 31500, trend: 31500 }, 4), null);
eq("Skyridge box: nobody selling, 99999 typed in", price({ avg: 99999, low: null, trend: 96995.81 }, 4), null);
eq("Lillie, Collection Moon: cheapest is 24 times under", price({ low: 100, trend: 3411.28, avg7: 2419.7, avg30: 2500 }), null);
eq("one wild week falls back on the trend", price({ low: 20, trend: 30, avg7: 100, avg30: 31 }), 30);
eq("a sealed move the asking price followed", Math.round(sealedMove({ trend: 120, low: 110 }, { trend: 100, low: 95 }) * 100), 20);
eq("one it didn't", sealedMove({ trend: 120, low: 95 }, { trend: 100, low: 95 }), null);
eq("an untouched trend isn't a steady price", sealedMove({ trend: 100, low: 95 }, { trend: 100, low: 95 }), null);

/* -- cards --------------------------------------------------------------------- */
for (const [t, want] of [["Trainer - Supporter", "supporter"], ["Trainer - Item", "trainer"], ["Trainer - Pokémon Tool", "trainer"], ["Basic Energy", "energy"], ["Dragon;Dragon", "pokemon"], [undefined, null]]) {
  eq(`card type ${t}`, cardType(t), want);
  if (want && !CARD_TYPES[want]) eq(`${want} is a card type the Studio knows`, false, true);
}
eq("number and aside off", cardBase("Squirtle - 007/165 (Master Ball Pattern)"), "Squirtle");
eq("Ho-Oh keeps its name", cardBase("Ho-Oh BREAK"), "Ho-Oh BREAK");
eq("Full Art is no variant", variantOf("Bede (Full Art)"), "");
eq("a stamp is", variantOf("Gigalith 53/98 (Prerelease) [Staff]"), "prerelease+staff");
const P = (id, name, number, extra = {}) => ({ id, name, number, image: `pic${id}`, sealed: false, ...extra });
const set151 = indexProducts([
  P(1, "Geodude - 074/165", "074/165"), P(2, "Geodude - 074/165 (Master Ball Pattern)", "074/165"), P(3, "Geodude - 074/165 (Poke Ball Pattern)", "074/165"),
  P(4, "Mew ex - 151/165", "151/165"), P(5, "Nidoran F - 029/165", "029/165"), P(6, "Pikachu (Prerelease)", "025/165"), P(7, "Code Card - 151 Booster", null)
]);
const pic = (name, number) => matchProduct({ name, number }, set151).product?.id ?? null;
eq("plain Geodude", pic("Geodude [Tackle | Rock Throw]", "74"), 1);
eq("Master Ball Geodude", pic("Geodude (Master Ball Pattern)", "74"), 2);
eq("a reverse holo is none of the three", pic("Geodude (Reverse Holo)", "74"), null);
eq("right number, wrong Pokémon", pic("Graveler", "74"), null);
eq("Mewtwo isn't Mew", pic("Mewtwo ex", "151"), null);
eq("only a stamped copy to show", pic("Pikachu", "25"), null);
eq("no number, one of that name", pic("Mew ex", null), 4);
eq("no number, three of that name: only the plain one", pic("Geodude", null), 1);
eq("a code card is not a card", pic("Code Card", null), null);
eq("promo 1 is SWSH001", matchProduct({ name: "Zacian V", number: "1" }, indexProducts([P(1, "Zacian V", "SWSH001"), P(2, "Zamazenta V", "SWSH002")])).product?.id, 1);
eq("two cards sharing the digits is no answer", matchProduct({ name: "Bulbasaur", number: "1" }, indexProducts([P(1, "Bulbasaur", "TG01"), P(2, "Bulbasaur", "GG01")])).product, null);

/* -- sets ------------------------------------------------------------------------ */
for (const [a, b] of [["Delta Reign", "ME06: Delta Reign"], ["Lost Thunder", "SM - Lost Thunder"], ["EX Unseen Forces", "Unseen Forces"], ["Scarlet & Violet", "SV01: Scarlet & Violet Base Set"],
  ["Pokémon Card 151", "SV2a: Pokemon Card 151"], ["Terastal Festival ex", "SV8a: Terastal Fest ex"], ["Black Bolt JP", "SV11B: Black Bolt"], ["MEGA Dream ex", "M2a: High Class Pack: MEGA Dream ex"]]) eq(`${a} is ${b}`, setKey(a), setKey(b));
for (const [a, b] of [["Base Set", "Base Set 2"], ["Dragon", "Dragon Majesty"], ["Team Rocket", "Team Rocket Returns"], ["Base Set", "Base Set (Shadowless)"]]) eq(`${a} is not ${b}`, setKey(a) === setKey(b), false);
const names = ["Exeggcute", "Snover", "Shuckle", "Heracross", "Volbeat", "Beedrill", "Kakuna", "Weedle", "Pansage", "Simisage"];
const theirs = (id, lang, name, cards) => ({ id, lang, name, code: "", index: indexProducts(cards.map((n, i) => P(i, n, String(i + 1)))) });
const both = [theirs(1, "ja", "SM6: Forbidden Light", names), theirs(2, "en", "SM - Forbidden Light", names), theirs(3, "en", "SM - Other", ["Mew", "Muk"])];
const cards = names.map((name, i) => ({ name, number: String(i + 1) }));
const which = (e) => matchGroup({ cards, ...e }, both)?.group.id ?? null;
eq("a name in both languages, marked Japanese", which({ name: "Forbidden Light", lang: "ja" }), 1);
eq("a name in both languages, unmarked", which({ name: "Forbidden Light" }), 2);
eq("the name fits but the cards don't", which({ name: "Forbidden Light", lang: "en", cards: ["Mew", "Muk", "Abra", "Onix", "Jynx"].map((name) => ({ name, number: "9" })) }), null);
eq("no name and either would do", which({ name: "" }), null);

/* -- sealed pictures ----------------------------------------------------------------- */
const boxes = ["Evolving Skies Elite Trainer Box [Flareon/Jolteon/Umbreon/Leafeon]", "Evolving Skies Elite Trainer Box [Glaceon/Vaporeon/Sylveon/Espeon]", "Evolving Skies Elite Trainer Box [Set of 2]", "Evolving Skies Elite Trainer Box Case",
  "Evolving Skies Pokemon Center Elite Trainer Box [Glaceon/Vaporeon/Sylveon/Espeon] (Exclusive)", "Evolving Skies Booster Box", "Evolving Skies Half Booster Box", "Evolving Skies Booster Pack", "Evolving Skies Sleeved Booster Pack",
  "Evolving Skies 3 Pack Blister [Umbreon]", "Evolving Skies Single Pack Blister [Eevee]", "Evolving Skies Build & Battle Stadium"].map((name, id) => ({ id, name }));
const box = (name) => matchSealed(name, "Evolving Skies", boxes)?.id ?? null;
eq("[LUJF] is the Umbreon box", box("Evolving Skies Elite Trainer Box [LUJF]"), 0);
eq("[SEGV] is the Sylveon box", box("Evolving Skies Elite Trainer Box [SEGV]"), 1);
eq("a box with two designs, ours not saying which", box("Evolving Skies Elite Trainer Box"), null);
eq("Pokémon Center box, the other design", box("Evolving Skies Pokémon Center Elite Trainer Box [FJUL]"), null);
eq("Pokémon Center box", box("Evolving Skies Pokémon Center Elite Trainer Box [GVSE]"), 4);
eq("booster box", box("Evolving Skies Booster Box"), 5);
eq("18 boosters is the half box", box("Evolving Skies Booster Box (18 Boosters)"), 6);
eq("a loose booster", box("Evolving Skies Booster"), 7);
eq("a sleeved one", box("Evolving Skies Sleeved Booster"), 8);
eq("a six-card booster is neither", box("Evolving Skies Booster (6 Cards)"), null);
eq("3-Pack Blister", box("Evolving Skies: Umbreon 3-Pack Blister"), 9);
eq("1-Pack Blister", box("Evolving Skies: Eevee 1-Pack Blister"), 10);
eq("a blister they don't have", box("Evolving Skies: Umbreon 1-Pack Blister"), null);
eq("Stadium Box", box("Evolving Skies Build & Battle Stadium Box"), 11);
eq("initials written out", spellOut("Evolving Skies Elite Trainer Box [LUJF]", boxes[0]), "Evolving Skies Elite Trainer Box (Flareon, Jolteon, Umbreon, Leafeon)");
const one = (name, set, ...list) => matchSealed(name, set, list.map((n, id) => ({ id, name: n })))?.id ?? null;
eq("the design named in brackets", one("Primal Clash Elite Trainer Box (Kyogre)", "Primal Clash", "Elite Trainer Box [Groudon]", "Elite Trainer Box [Kyogre]"), 1);
eq("a tin with a second Pokémon on it", one("151: Gengar Mini Tin", "151", "151 Mini Tin [Gengar & Poliwag]", "151 Mini Tin [Hitmonlee & Kadabra]"), 0);
eq("a deck by its Pokémon", one("Ultra Prism: Empoleon Theme Deck", "Ultra Prism", 'Ultra Prism Theme Deck - "Mach Strike" [Garchomp]', 'Ultra Prism Theme Deck - "Imperial Command" [Empoleon]'), 1);
eq("an EX-era set they file without the EX", one("EX Deoxys Booster", "Deoxys", "Deoxys Booster Pack"), 0);
eq("1st Edition isn't the plain box", one("Neo Genesis Booster Box", "Neo Genesis", "Neo Genesis Booster Box [1st Edition]", "Neo Genesis Booster Box [Unlimited Edition]"), 1);
eq("the plain Elite Trainer Box isn't the Pokémon Center one", one("White Flare Elite Trainer Box", "White Flare", "White Flare Pokemon Center Elite Trainer Box (Exclusive)"), null);
eq("an EU tin isn't the US one", one("Divergent Powers Tins: Hisuian Decidueye V Tin (EU Version)", "", "Divergent Powers Tin [Hisuian Decidueye V]"), null);

/* -- the job ----------------------------------------------------------------------------- */
const job = readFileSync(new URL("./build-post-items.mjs", import.meta.url), "utf8");
eq("the job never asks SoldComps", /soldcomps/i.test(job), false);
eq("a missing migration is a warning, not a crash", /err\.missing/.test(job) && /053_post_items\.sql/.test(job), true);
eq("it refuses to replace a full table with a thin one", /refusing to replace/.test(job), true);
eq("a first run that fell over is finished by the next one", /post_facets\?select=id/.test(job) && /!finished/.test(job), true);

if (failed) { console.error(`\npost items: ${failed} of ${ran} failed.`); process.exit(1); }
console.log(`post items: ${ran} cases hold.`);
