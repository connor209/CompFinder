/** One search shared by a dozen cards: scripts/lib/bulk-sold.mjs and the UK-only lookup behind it. */
import { readFileSync } from "node:fs";
import { cacheKeyFor } from "../apps/public/lib/cache-key.js";
import { priceCard } from "../apps/public/lib/price.js";
import { fromUk, ukSales } from "../apps/public/lib/uk-only.js";
import { LONGEST, cardsOf, gapsIn, isLow, passesFor, printingOf, salesOf, searchesFor } from "./lib/bulk-sold.mjs";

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

/* -- a set by kind of card ---------------------------------------------------- */
{
  const at = Date.parse("2026-12-29T12:00:00Z"), kind = (n) => (n > 131 ? "Special Illustration Rare" : n % 5 === 0 ? "Double Rare" : "Common");
  const rows = Array.from({ length: 180 }, (_, i) => row(i + 1, { rarity: kind(i + 1), name: i + 1 === 101 ? "Ultra Ball" : `Card ${i + 1}` }));
  const held = new Map([[1161, { pence: 90000, uk_used: 20, sales_week: 40, looked_at: "2026-12-28T06:00:00Z" }], [1160, { pence: 5000, uk_used: 20, sales_week: 40, looked_at: "2026-12-01T06:00:00Z" }]]);
  const { passes, tracked } = passesFor("Prismatic Evolutions", rows, { held, now: at }), all = passes.flatMap((p) => p.searches), ids = (i) => passes[i].searches.flatMap((s) => s.cards.map((c) => c.cardmarket_id)).sort((a, b) => a - b), low = rows.filter(isLow).map((r) => r.cardmarket_id);
  eq("five passes", passes.map((p) => p.name), ["valuable cards", "ordinary copies", "reverse holos", "Poke Ball patterns", "Master Ball patterns"]);
  eq("a fast seller the tracker has this week is left to it", tracked.map((c) => c.cardmarket_id), [1161]);
  eq("one it hasn't is searched alone", passes[0].searches[0].cards.map((c) => c.cardmarket_id), [1160]);
  eq("every other valuable card once", ids(0), rows.filter((r) => !isLow(r) && r.cardmarket_id !== 1161).map((r) => r.cardmarket_id));
  eq("every cheaper card once in each printing", [ids(1), ids(2), ids(3)], [low, low, low]);
  eq("trainers have no Master Ball pattern", ids(4), low.filter((id) => id <= 1092));
  eq("no search is too long", all.filter((s) => s.query.length > LONGEST).map((s) => s.query), []);
  eq("the ordinary copies keep the other printings out", / -reverse -ball -choose/.test(passes[1].searches[0].query), true);
  eq("unless a card in the group is called one", passes[1].searches.find((s) => s.cards.some((c) => c.name === "Ultra Ball")).query.includes("-ball"), false);
  eq("each printing is asked for by name", [passes[2], passes[3], passes[4]].map((p) => p.searches[0].query.split(" (0")[0]), ["prismatic evolutions reverse", "prismatic evolutions (ball,pokeball)", "prismatic evolutions (master,masterball)"]);
  eq("a set without ball patterns has three", passesFor("Surging Sparks", rows).passes.length, 3);
  eq("Scarlet & Violet is on every set of the era, so its numbers carry the total", searchesFor("Scarlet & Violet", rows.slice(0, 2))[0].query, "(001/198,002/198) -choose -pick -select -singles -sealed");
  eq("151 is in every title of 151, so that card goes alone", searchesFor("151", rows).filter((s) => s.cards.length === 1 && [151, 165].includes(Number(s.cards[0].collector_number))).length, 2);
  const guide = new Map([[1001, 500], [1002, 50], [1003, 900], [1004, 900], [1005, 2000]]);
  eq("gaps: worth £1, short of sales, most valuable first, never one the tracker has", gapsIn(rows.slice(0, 5), { used: new Map([[1003, 5]]), guide, tracked: [rows[4]] }).map((c) => c.cardmarket_id), [1004, 1001]);
}

/* -- which printing a title is, off real ones -------------------------------- */
for (const [title, name, kind] of [
  ["Erika's Oddish 001/217 Common Ascended Heroes Pokemon Near Mint", "Erika's Oddish", "plain"],
  ["Erika's Oddish (Energy Symbol Pattern) ME: Ascended Heroes 001/217 Reverse Holo", "Erika's Oddish", "energy"],
  ["ME: Ascended Heroes #001/217 Erika's Oddish (Poke Ball)", "Erika's Oddish", "pokeball"],
  ["Umbreon 059/131 Master Ball Reverse Holo Prismatic Evolutions", "Umbreon", "masterball"],
  ["Umbreon 059/131 Pokéball Pattern Prismatic Evolutions", "Umbreon", "pokeball"],
  ["Umbreon 059/131 Masterball Holo Prismatic Evolutions", "Umbreon", "masterball"],
  ["Umbreon 059/131 Poke Ball / Master Ball Prismatic Evolutions", "Umbreon", "ball"],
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
  const job = readFileSync(new URL("./sweep-set.mjs", import.meta.url), "utf8");
  eq("a price is kept only when asked, in tables no page reads", [job.match(/upsert\("\w+"/g), job.indexOf("if (save) {") > 0 && job.indexOf("if (save) {") < job.indexOf('upsert("')], [['upsert("swept_sales"', 'upsert("swept_prices"'], true]);
  eq("and it checks it can keep them before a lookup is spent", job.indexOf("067_swept_prices.sql") < job.indexOf("await lookups(BASE)"), true);
  eq("it reads what is left by the name the site gives it", /left\?\.usage\?\.left/.test(job) && /left: remaining/.test(readFileSync(new URL("../apps/public/lib/budget.js", import.meta.url), "utf8")), true);
  eq("and stops at once if the site doesn't know the option", job.indexOf("json.ukOnly !== true") > 0 && job.indexOf("json.ukOnly !== true") < job.indexOf("pot.push"), true);
}
console.log(failures ? `✗ ${failures} of ${ran} shared search checks failed` : `✓ ${ran} shared search checks`);
process.exit(failures ? 1 : 0);
