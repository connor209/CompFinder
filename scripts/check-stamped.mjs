/**
 * Cards sold twice under one number, the ordinary one and the stamped one.
 *
 *   node scripts/check-stamped.mjs      (or: npm run check)
 */
import { APART, EACH, saysStamped, twoVersions } from "../apps/public/lib/stamped.js";
import { priceCard } from "../apps/public/lib/price.js";
import { labelFor, shortLabel } from "../apps/public/lib/exclusions.js";
import { caveatsFor, namesPromo } from "../apps/public/lib/caveats.js";

let failures = 0, ran = 0;
const eq = (what, got, want) => { ran++; if (JSON.stringify(got) !== JSON.stringify(want)) { failures++; console.error(`  ${what}: wanted ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); } };

/* Real titles, Zarude MEP 088, December 2026. */
const STAMPED = ["Pokémon TCG - Zarude 088 Promo - Pokémon Center Stamped - Pitch Black - NM", "Pokémon Centre stamped Zarude 088/ pitch black Promo Holo English", "Pokémon TCG Zarude Full Art Pitch Black Etb 088 Pokecentre Stamp Promo Sealed", "Zarude - Stamped Promo - Mega Evolutions - MEP088 - English", "Zarude 088 Pokemon Center Promo Holo Basic HP 130 EN Pokémon TCG"];
const ORDINARY = ["Zarude 088 MEP Black Star Promos Promo NM Pokemon Card", "Pokémon TCG Zarude Promo 088 PITCH BLACK ETB PROMO", "Zarude MEP 088 Pokemon Card TCG. Black Star Promo", "Zarude - MEP088 - Black Star Promo - Pokémon TCG Combined Postage", "Zarude 088 Promo Mega Evolution Promo Pokemon Holo Near Mint", "Zarude MEP 088 Pitch Black ETB Promo Illustration Rare Pokemon NM"];
eq("which titles say so", [...STAMPED, ...ORDINARY].map(saysStamped), [...STAMPED.map(() => true), ...ORDINARY.map(() => false)]);
eq("and what isn't saying so", ["Zarude 088 unstamped", "Zarude 088 not Pokemon Center", "Zarude 088 non-stamped promo", "Send a stamped addressed envelope", "Pokemon Centre-parts jumbo", null].map(saysStamped), [false, false, false, false, true, false]);

const of = (n, pence, stamped) => Array.from({ length: n }, (_, i) => ({ title: (stamped ? STAMPED : ORDINARY)[i % 5], pence: pence + i }));
eq("far enough apart, and enough of each", twoVersions([...of(4, 1000, true), ...of(5, 300, false)]), { pence: 1002, used: 4 });
eq("a promo only ever sold there: both kinds of title fetch the same", twoVersions([...of(4, 1000, true), ...of(5, 950, false)]), null);
eq("too few either side", [twoVersions([...of(EACH - 1, 1000, true), ...of(9, 300, false)]), twoVersions([...of(9, 1000, true), ...of(EACH - 1, 300, false)])], [null, null]);
eq("cheaper stamped ones aren't a second version", twoVersions([...of(4, 300, true), ...of(4, 900, false)]), null);
eq("the line", [APART, EACH], [1.4, 3]);

/* -- through the pipeline ---------------------------------------------------- */
// "MEP088" run together isn't read as 088 by the name rule, and core takes "088 … HP 130 EN" for a lot, so those are respelled here.
let id = 0;
const [ST, OR] = [STAMPED, ORDINARY].map((l) => l.map((t) => t.replace("MEP088", "MEP 088").replace("088/ ", "088 ").replace(" HP 130 EN", "")));
const sale = (title, pence, from = "") => ({ title, itemPricePence: pence, postagePence: 0, condition: "", itemLocation: from, _source: { itemId: String(++id), endedAt: new Date(Date.now() - id * 3600e3).toISOString(), currency: "GBP" } });
const card = { id: 895779, name: "Zarude", number: "088", set: "MEP Black Star Promos", rarity: "Promo", game: "pokemon", language: "English", q: "Zarude 088 MEP Black Star Promos" };
const comps = [...ST.map((t, i) => sale(t, 950 + i * 10)), ...OR.map((t, i) => sale(t, 280 + i * 10))];
const p = priceCard(card, comps);
eq("the ordinary one is priced alone", [p.pence >= 280 && p.pence <= 330, p.used, p.stamped], [true, 6, { pence: 970, used: 5 }]);
eq("the stamped ones are left out and named", p.excludedComps.map((c) => c.exclusionReason), STAMPED.map(() => "stampedCopy"));
eq("every sale once", p.used + p.excluded, comps.length);
eq("and it has words", [labelFor("stampedCopy"), shortLabel("stampedCopy")], ["Stamped copies, which are priced apart", "Stamped"]);
const asked = priceCard({ ...card, asked: "Zarude 088 Pokemon Center" }, comps);
eq("asked for the stamped one, it's the other way round", [asked.pence >= 950, asked.used, asked.stamped, asked.excluded], [true, 5, null, 6]);
const only = priceCard(card, [...ST.map((t, i) => sale(t, 950 + i * 10)), ...OR.map((t, i) => sale(t, 900 + i * 10))]);
eq("a promo with one version keeps every sale", [only.used, only.stamped], [11, null]);
const main = { ...card, set: "Pitch Black", rarity: "Common", number: "012", q: "Zarude 012 Pitch Black" }, swap = (t) => `${t.replace(/088/, "012").replace(/Promos?/gi, "")} Pitch Black`;
eq("a set card with a stamped twin is the same", priceCard(main, comps.map((c) => ({ ...c, title: swap(c.title) }))).stamped, { pence: 970, used: 5 });
const said = caveatsFor({ rec: p.rec, derived: { stamped: p.stamped }, card });
eq("the page says what a stamped one goes for", said.some((c) => c.text === "If yours has a stamp on it, like Pokémon Center's, it's worth more than this: about £9.70."), true);

/* -- whether the sales name the promo set ------------------------------------ */
const mep = { ...card, code: "MEP" }, sm = { number: "SM60", code: "SM", set: "SM Black Star Promos" }, xy = { number: "XY17", code: "XYPR", set: "XY Black Star Promos" };
eq("how sellers name a promo set", [[mep, "Zarude MEP 088 NM"], [mep, "Zarude - MEP088"], [mep, "Zarude 088 MEP Promo Pitch Black Black Star Holo"], [sm, "Charizard GX SM60 Hidden Fates"], [xy, "Charizard EX XY17 promo"]].map(([c, t]) => namesPromo(c, t)), [true, true, true, true, true]);
eq("and what doesn't name one", [[mep, "Zarude 088 Pitch Black NM"], [mep, "Zarude Promo 088"], [sm, "Charizard GX SM Burning Shadows"], [sm, "Charizard SM 60/147"], [sm, "Charizard SM600"], [mep, null]].map(([c, t]) => namesPromo(c, t)), [false, false, false, false, false, false]);
const doubt = (c, titles) => caveatsFor({ rec: { note: `x ⚠ Set "${c.set}" confirmed in only 0/${titles.length} comps used — some may be a different print, worth a quick check.`, included: titles.map((title) => ({ title })) }, derived: {}, card: c }).filter((x) => /may be another printing/.test(x.text)).map((x) => x.text);
eq("no warning when every sale names it, and a true count when some don't", [doubt(mep, ["Zarude MEP 088", "Zarude 088 Black Star Promo"]), doubt(mep, ["Zarude MEP 088", "Zarude 088"])], [[], ["1 of the 2 sales name MEP Black Star Promos. The rest may be another printing."]]);
eq("a set card's warning is left alone", doubt({ set: "Evolving Skies", number: "215", code: "EVS" }, ["Umbreon 215 EVS", "Umbreon 215"]).length, 1);

console.log(failures ? `check-stamped: ${failures} of ${ran} FAILED` : `check-stamped: ${ran} cases pass`);
process.exit(failures ? 1 : 0);
