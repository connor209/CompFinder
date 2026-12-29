/** One search shared by a dozen cards: scripts/lib/bulk-sold.mjs and the UK-only lookup behind it. */
import { readFileSync } from "node:fs";
import { cacheKeyFor } from "../apps/public/lib/cache-key.js";
import { priceCard } from "../apps/public/lib/price.js";
import { fromUk, ukSales } from "../apps/public/lib/uk-only.js";
import { LONGEST, cardsOf, printingOf, salesOf, searchesFor } from "./lib/bulk-sold.mjs";

let ran = 0, failures = 0;
const eq = (what, got, want) => { ran++; if (JSON.stringify(got) !== JSON.stringify(want)) { failures++; console.error(`✗ ${what}\n    got  ${JSON.stringify(got)}\n    want ${JSON.stringify(want)}`); } };

/* -- the searches ------------------------------------------------------------ */
const row = (n, over = {}) => ({ cardmarket_id: 1000 + Number(n), collector_number: String(n).padStart(3, "0"), name: `Card ${n}`, rarity: "Common", ...over });
{
  const rows = Array.from({ length: 295 }, (_, i) => row(i + 1));
  const s = searchesFor("Ascended Heroes", rows);
  eq("twenty-six searches cover 295 cards", s.length, 26);
  eq("the card numbered as the total is searched by name, or it takes the whole search", [s.at(-1).cards.length, s.at(-1).query], [1, "ascended heroes card 217 217 -choose -pick -select -singles -sealed"]);
  eq("each card is in exactly one", s.flatMap((x) => x.cards.map((c) => c.cardmarket_id)).sort((a, b) => a - b), rows.map((r) => r.cardmarket_id));
  eq("none is longer than the site takes", s.every((x) => x.query.length <= LONGEST), true);
  eq("it reads as any of these numbers, with no pick-your-card lists", searchesFor("Ascended Heroes", rows.slice(0, 2))[0].query, "ascended heroes (001,002) -choose -pick -select -singles -sealed");
  eq("past the set's total, slabs are kept out so they don't fill the page", / -psa -cgc$/.test(s.at(-2).query), true);
  eq("a long set name gets smaller groups, not a cut search", searchesFor("Play! Pokémon Prize Pack Series Three and a long name", rows).every((x) => x.query.length <= LONGEST), true);
  eq("one row a number, never a promo or a code card, in number order", cardsOf([row(3), row(1), row(1, { cardmarket_id: 5000 }), row(2, { rarity: "Promo" }), row(4, { rarity: "Online Code Card" }), row(5, { collector_number: "TG05" })]).map((r) => r.cardmarket_id), [1001, 1003]);
}

/* -- which printing a title is, off real ones -------------------------------- */
for (const [title, name, kind] of [
  ["Erika's Oddish 001/217 Common Ascended Heroes Pokemon Near Mint", "Erika's Oddish", "plain"],
  ["Erika's Oddish (Energy Symbol Pattern) ME: Ascended Heroes 001/217 Reverse Holo", "Erika's Oddish", "energy"],
  ["ME: Ascended Heroes #001/217 Erika's Oddish (Poke Ball)", "Erika's Oddish", "ball"],
  ["Wurmple (Love Ball) 011/217 Common Ascended Heroes Pokemon Reverse Holo NM", "Wurmple", "ball"],
  ["Chikorita (Cosmos Holo) 008/217 Common Ascended Heroes Pokemon Near Mint", "Chikorita", "cosmos"],
  ["Pokémon TCG - Erika's Victreebel - Rev-Holo - ME: Ascended Heroes - 006/217", "Erika's Victreebel", "reverse"],
  ["ME: Ascended Heroes #264/217 Ultra Ball", "Ultra Ball", "plain"],
  ["Prism Energy 216/217 Ascended Heroes", "Prism Energy", "plain"],
  ["Prism Energy (Energy Symbol Pattern) 216/217 Ascended Heroes", "Prism Energy", "energy"],
  ["Team Rocket's Murkrow 126/217 Ascended Heroes", "Team Rocket's Murkrow", "plain"],
  ["Team Rockets Murkrow 126/217 (Team Rocket) Reverse Holo", "Team Rocket's Murkrow", "energy"]
]) eq(`${kind}: ${title}`, printingOf(title, name).kind, kind);
eq("the printing's words are taken out and the name put back", printingOf("Prism Energy (Energy Symbol Pattern) 216/217 Ascended Heroes", "Prism Energy").title, "Prism Energy 216/217 Ascended Heroes");

/* -- whose sale it is -------------------------------------------------------- */
{
  const card = { name: "Wurmple", number: "011", set: "Ascended Heroes", q: "Wurmple 011 Ascended Heroes" };
  let id = 0;
  const sale = (title, pence = 99, over = {}) => ({ title, itemPricePence: pence, postagePence: 0, condition: "", itemLocation: null, _source: { itemId: String(over.id || ++id), endedAt: "2026-12-20" } });
  const mine = [1, 2, 3].map(() => sale("Wurmple 011/217 Ascended Heroes"));
  const got = salesOf(card, 217, [...mine, sale("Wurmple 011/217 Ascended Heroes", 99, { id: 1 }),
    sale("Silcoon 012/217 Ascended Heroes"), sale("Wurmple 11/217 (Love Ball) Ascended Heroes", 150), sale("Brock's Vulpix 011/132 Gym Heroes"),
    sale("Wurmple 011/217 and Silcoon 012/217 Ascended Heroes"), sale("Wurmple Ascended Heroes 2026 011"), sale("Eelektrik 111/217")]);
  eq("only this card's own number over its set's total, each sale once", [got.plain.length, got.ball.length, Object.keys(got)], [3, 1, ["plain", "ball"]]);
  eq("a ball pattern is priced as the card once its words are out", priceCard(card, [0, 1, 2, 3, 4].map(() => ({ ...got.ball[0], _source: { itemId: String(++id), endedAt: "2026-12-20" } }))).pence, 150);
}

/* -- UK sellers alone -------------------------------------------------------- */
eq("which countries are the UK", ["GB", "United Kingdom", "from United Kingdom", "Leeds, United Kingdom"].map((itemLocation) => fromUk({ itemLocation })), [true, true, true, true]);
eq("which aren't", ["United States", "from Japan", "Ukraine", "Ireland"].map((itemLocation) => fromUk({ itemLocation })), [false, false, false, false]);
eq("no country is unsaid", fromUk({}), null);
{
  const comp = (itemId, itemLocation) => ({ itemLocation, _source: { itemId } });
  const got = ukSales([comp("1", null), comp("2", "United States"), comp("3", "United Kingdom")], [{ itemId: "1" }, { itemId: "2", itemLocation: "United States" }, { itemId: "3", itemCountry: "GB" }]);
  eq("a sale from abroad goes even when eBay sends it anyway, and is counted", [got.comps.map((c) => [c._source.itemId, c.itemLocation]), got.tally], [[["1", null], ["3", null]], { uk: 1, unsaid: 1, abroad: 1 }]);
}
{
  const q = "ascended heroes (001,002) -choose -pick";
  eq("its own place in the cache, so no page ever reads it", cacheKeyFor(q, true, 90, "GB") === cacheKeyFor(q, true, 90), false);
  const route = readFileSync(new URL("../apps/public/app/api/price/route.js", import.meta.url), "utf8");
  eq("only our own jobs can ask for it", /const seller = trusted && sold && body\.ukOnly === true \? UK_SELLERS : "";/.test(route), true);
  eq("a visitor's search is sent exactly as before", /\$\{seller && `&sellerCountry=\$\{seller\}`\}/.test(route), true);
  const job = readFileSync(new URL("./test-bulk-set.mjs", import.meta.url), "utf8");
  eq("the test saves no price", /upsert|remove\(|method: "(PATCH|DELETE)"/.test(job), false);
  eq("it reads what is left by the name the site gives it", /left\?\.usage\?\.left/.test(job) && /left: remaining/.test(readFileSync(new URL("../apps/public/lib/budget.js", import.meta.url), "utf8")), true);
  eq("and stops at once if the site doesn't know the option", job.indexOf("json.ukOnly !== true") > 0 && job.indexOf("json.ukOnly !== true") < job.indexOf("sales.push"), true);
}
console.log(failures ? `✗ ${failures} of ${ran} shared search checks failed` : `✓ ${ran} shared search checks`);
process.exit(failures ? 1 : 0);
