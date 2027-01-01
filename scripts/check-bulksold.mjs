/** One search shared by a dozen cards: scripts/lib/bulk-sold.mjs and the UK-only lookup behind it. */
import { DAILY_LIMIT, rawOnly } from "../apps/public/lib/studio/builds.js";
import { ours } from "../apps/public/lib/budget.js";
import { leftToday } from "./lib/track-sold.mjs";
import { readFileSync } from "node:fs";
import { cacheKeyFor } from "../apps/public/lib/cache-key.js";
import { priceCard } from "../apps/public/lib/price.js";
import { fromUk, ukSales } from "../apps/public/lib/uk-only.js";
import { gaugeFor, gaugesFrom, listKind } from "../apps/public/lib/price-gauge.js";
import { ERA_LISTS, GUIDE_SETS, TRIED_SETS, eraGuides, guideSearches, listIsFor } from "./lib/guide-sets.mjs";
import { setTotal } from "../apps/public/lib/set-totals.js";
import { anotherThing, ERA, LONGEST, VALUABLE, dueSweeps, fromKept, gaugeSearches, FULL_FROM, FULL_SETS, VINTAGE, WORTH, handOn, setOfSearch, totalOf, cardsOf, gapsIn, isLow, passesFor, printingOf, salesOf, searchesFor } from "./lib/bulk-sold.mjs";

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

/* -- "pick your card" lists, as a rough guide ---------------------------------- */
for (const [title, kind] of [
  ["ASCENDED HEROES  - COMMON / UNCOMMON - SELECT YOUR OWN", "plain"],
  ["Ascended Heroes | Non Holo Singles | Common | Uncommon | Pokémon TCG", "plain"],
  ["Pokemon Ascended Heroes Reverse Holo (ENERGY SYMBOL)   Select Your Card", "reverse"],
  ["Pokemon - Ascended Heroes [Poke Ball] Reverse Holo - Singles", "pokeball"],
  ["Prismatic Evolutions Master Ball Reverse Holo Choose Your Card", "masterball"],
  // A mix is nobody's price.
  ["Pokémon - Ascended Heroes -Reverse Holo / Holo Cards - Singles", null],
  ["Pokémon Ascended Heroes | Holos & Reverse Holos Singles | NM+", null],
  ["Pokemon - Prismatic Evolutions Reverse & Regular Holo Singles - Choose Your Card", null],
  ["Prismatic Evolutions Regular Reverse Holos Choose Your Own Pokemon TCG", "reverse"],
  ["Prismatic Evolutions Common Uncommon Reverse Holo Pick Your Card", null],
  ["Prismatic Evolutions Pokeball / Masterball Pick Your Card", null],
  // More than one card, a dear kind of card, or a card that says its own number.
  ["Ascended Heroes - Trainer - Playsets - x4 of Chosen Card Select Common", null],
  ["Ascended Heroes || All ex Singles || Pokemon TCG || FREE P&P", null],
  ["Prismatic Evolutions Common Singles BUY 5 GET 10 FREE", null],
  ["Prismatic Evolutions Japanese Reverse Holo Choose Your Card", null],
  ["Budew 004/131 Common Prismatic Evolutions Select Condition", null],
  ["Budew Common Prismatic Evolutions", null]
]) eq(`${kind || "no kind"}: ${title}`, listKind(title), kind);
{
  const list = (id, pence, post = 0) => ({ title: "Prismatic Evolutions Common / Uncommon - Choose Your Card", itemPricePence: pence, postagePence: post, _source: { itemId: String(id) } });
  const eight = [100, 100, 120, 140, 160, 180, 200, 900].map((p, i) => list(i + 1, p));
  eq("the middle half, so one dear list can't stretch it", gaugesFrom(eight), [{ printing: "plain", low: 115, high: 185, lists: 8 }]);
  eq("off this set's lists alone", [gaugesFrom(eight, "Prismatic Evolutions").length, gaugesFrom(eight, "Ultra Prism").length], [1, 0]);
  eq("Master Ball patterns get none", gaugesFrom(eight.map((x) => ({ ...x, title: "Prismatic Evolutions Master Ball - Choose Your Card" }))), []);
  eq("a busy list has one vote", gaugesFrom([...eight.slice(0, 7), ...Array.from({ length: 20 }, () => list(1, 100))]), []);
  eq("with its postage", gaugesFrom(Array.from({ length: 8 }, (_, i) => list(i, 99, 91)))[0].low, 190);
  const g = [{ printing: "plain", low: 100, high: 200, lists: 9 }, { printing: "reverse", low: 120, high: 250, lists: 9 }], card = { rarity: "Common", printing: "plain", used: 2, guide: 40 };
  eq("shown for a cheap card with under three sales", gaugeFor(card, g), g[0]);
  eq("never for one with its own price", gaugeFor({ ...card, used: 3 }, g), null);
  eq("nor one Cardmarket puts well above it", gaugeFor({ ...card, guide: 600 }, g), null);
  eq("nor a valuable card, nor a rare on what commons go for", [gaugeFor({ ...card, rarity: "Double Rare" }, g), gaugeFor({ ...card, rarity: "Rare" }, g), gaugeFor({ ...card, rarity: "Rare", printing: "reverse" }, g)], [null, null, g[1]]);
}

/* -- the sets we only read lists for ------------------------------------------- */
for (const [set, title, mine] of [
  ["Crown Zenith", "Pokemon Crown Zenith Reverse Holo Choose Your Card", true],
  ["Crown Zenith", "Pokémon Sword & Shield: Crown Zenith - Common/Uncommon - Pick Your Card", true],
  ["Crown Zenith", "Choose Your Card Crown Zenith / Silver Tempest Commons", false],
  ["Crown Zenith", "Sword and Shield Common Uncommon Singles", false],
  ["Sword & Shield", "Sword & Shield Base Set Common Uncommon Choose Your Card", true],
  ["Sword & Shield", "Sword & Shield Common Uncommon Choose Your Card", false],
  ["Sword & Shield", "Sword & Shield Base, Rebel Clash Commons Choose", false],
  ["Perfect Order", "Perfect Order Base Set Reverse Holo Choose Your Own", true],
  ["Hidden Fates", "Sun & Moon Hidden Fates /68 Base Reverse Holos Choose", true],
  ["Evolutions", "Pokemon XY Evolutions Reverse Holo Pick Your Card", true],
  ["Evolutions", "Prismatic Evolutions Reverse Holo Pick Your Card", false],
  ["Mega Evolution", "Mega Evolution Phantasmal Flames Reverse Holo Singles", false],
  ["Phantasmal Flames", "Mega Evolution Phantasmal Flames Reverse Holo Singles", true],
  ["Champion’s Path", "Pokemon Champion's Path Common Choose Your Card", true],
  ["Pokémon GO", "Pokémon GO Reverse Holo Choose", true],
  ["BREAKthrough", "XY Break Through Common Pick Your Card", true],
  ["Lost Thunder", "Lost Origin Common Pick Your Card", false],
  ["EX Unseen Forces", "Pokemon EX Unseen Forces Reverse Holo Choose", true]
]) eq(`${mine ? "" : "not "}${set}: ${title}`, listIsFor(set, title), mine);
eq("none of them is swept in full as well, or twice", [GUIDE_SETS.filter((s) => ERA.includes(s) || TRIED_SETS.includes(s)), new Set(GUIDE_SETS).size], [[], GUIDE_SETS.length]);
{
  let id = 0;
  const lists = (set, n, pence) => Array.from({ length: n }, () => ({ title: `${set} Reverse Holo Choose Your Card`, itemPricePence: pence, postagePence: 0, _source: { itemId: String(++id) } }));
  const got = eraGuides(new Map([["Team Up", lists("Team Up", 12, 200)], ["Lost Thunder", lists("Lost Thunder", 3, 200)], ["Hidden Fates", lists("Hidden Fates", 5, 200)], ["Lost Origin", lists("Lost Origin", 3, 900)], ["30th Celebration", []]]));
  eq("a thin set takes its era's guide, one with its own doesn't, and another era's never", got, ["Lost Thunder", "Hidden Fates"].map((set) => ({ set, printing: "reverse", low: 200, high: 200, lists: 20 })));
  eq("and only off plenty of them", [ERA_LISTS, eraGuides(new Map([["Lost Thunder", lists("Lost Thunder", 7, 200)], ["Hidden Fates", lists("Hidden Fates", 7, 200)]]))], [20, []]);
}
eq("two searches a set, one where there are no reverse holos", ["Lost Origin", "30th Celebration", "Jungle"].map((s) => guideSearches(s).length), [2, 1, 1]);
eq("an era's own set is asked for as the base set", guideSearches("Sword & Shield")[0].query, "sword shield base (choose,pick,select,singles) (common,uncommon) -reverse -ball");
eq("each fits, and is under 130 lookups all told", [GUIDE_SETS.flatMap(guideSearches).filter((s) => s.query.length > LONGEST), GUIDE_SETS.flatMap(guideSearches).length < 130], [[], true]);

/* -- what is due today --------------------------------------------------------- */
{
  const now = Date.parse("2026-12-30T07:00:00Z"), ago = (d) => new Date(now - d * 86400000).toISOString(), t = (set, pass, searches) => ({ set, pass, searches });
  const todo = [t("A", VALUABLE, 10), t("A", "reverse holos", 20), t("B", VALUABLE, 10), t("B", "reverse holos", 20)], names = (r) => r.picked.map((x) => `${x.set} ${x.pass}`);
  eq("never looked up: valuable cards first, whole passes only", [names(dueSweeps(todo, [], 20, now)), names(dueSweeps(todo, [], 40, now))], [["A valuable cards", "B valuable cards"], ["A valuable cards", "B valuable cards", "A reverse holos"]]);
  eq("but they never use the whole day while the rest wait", names(dueSweeps([...todo, t("C", VALUABLE, 10), t("D", VALUABLE, 10)], [], 50, now)), ["A valuable cards", "B valuable cards", "C valuable cards", "A reverse holos"]);
  eq("valuable cards weekly, the rest monthly", names(dueSweeps(todo, [["A", VALUABLE, 7], ["A", "reverse holos", 7], ["B", VALUABLE, 5], ["B", "reverse holos", 30]].map(([set_name, pass, d]) => ({ set_name, pass, done_at: ago(d), failed: 0 })), 99, now)), ["A valuable cards", "B reverse holos"]);
  eq("a pass with a search that failed is due in a week", names(dueSweeps([todo[1]], [{ set_name: "A", pass: "reverse holos", done_at: ago(7), failed: 1 }], 99, now)), ["A reverse holos"]);
  eq("nothing left today, nothing done", names(dueSweeps(todo, [], 0, now)), []);
  eq("we know how many cards are in every set of the era", ERA.filter((s) => !setTotal(s)), []);
  eq("no list search is too long", ERA.flatMap(gaugeSearches).filter((s) => s.query.length > LONGEST), []);
  eq("a slow seller's kept sales make a price", [fromKept([300, 100, 200]), fromKept([100, 200]), fromKept([])], [{ pence: 200, used: 3 }, { pence: 150, used: 2 }, null]);
}

/* -- every other English set, from 13 January 2027 ------------------------------ */
{
  const now = Date.parse("2027-01-20T07:00:00Z"), ago = (d) => new Date(now - d * 86400000).toISOString();
  const row = (n, rarity = "Common", name = `Card ${n}`) => ({ cardmarket_id: n, name, collector_number: String(n), rarity }), run = (a, b, rarity) => Array.from({ length: b - a + 1 }, (_, i) => row(a + i, rarity));
  eq("each has a total, none is there twice or in Scarlet & Violet", [FULL_SETS.filter((s) => !totalOf(s)), FULL_SETS.length - new Set(FULL_SETS).size, FULL_SETS.filter((s) => ERA.includes(s)), VINTAGE.filter((s) => !FULL_SETS.includes(s)), GUIDE_SETS.filter((s) => !FULL_SETS.includes(s))], [[], 0, [], [], []]);
  const ask = (set, n = 1) => searchesFor(set, run(n, n + 1))[0].query.replace(/ -.*/, "");
  eq("an older card goes by name, number and total", [ask("Jungle"), ask("EX Deoxys"), ask("Base Set"), ask("Base Set 2"), ask("HeartGold & SoulSilver")], ["jungle (1/64,2/64)", "deoxys (1/107,2/107)", "base (1/102,2/102)", "base (1/130,2/130)", "(heartgold,hgss) (1/123,2/123)"]);
  eq("past 100 the number is enough, except the set's own total", [ask("Lost Thunder", 120), ask("Lost Thunder", 213)], ["lost thunder (120,121)", "lost thunder (213,214/214)"]);
  eq("a newer card as it is printed", [ask("Lost Origin"), ask("Sword & Shield"), ask("Mega Evolution"), ask("Champion’s Path")], ["lost origin (001,002)", "(001/202,002/202)", "(mega,me01) (001/132,002/132)", "champions path (001,002)"]);
  const plans = [...ERA, ...FULL_SETS].map((set) => ({ set, passes: passesFor(set, [...run(1, totalOf(set) - 10), ...run(totalOf(set) - 9, totalOf(set) + 8, "Ultra Rare")]).passes })), every = plans.flatMap((p) => p.passes.flatMap((x) => x.searches.map((s) => ({ set: p.set, query: s.query }))));
  eq("none is too long, and no two sets ask the same thing", [every.filter((s) => s.query.length > LONGEST), every.length - new Set(every.map((s) => s.query)).size], [[], 0]);
  eq("and each can be told from its words, for its slabs", every.filter((s) => /\(\d/.test(s.query) && setOfSearch(`UK sellers only: ${s.query}`) !== s.set), []);
  eq("no reverse holos asked for where there are none", ["Jungle", "30th Celebration", "Lost Origin"].map((s) => plans.find((p) => p.set === s).passes.some((x) => x.name === "reverse holos")), [false, false, true]);
  const has = (r, name) => r.passes.find((p) => p.name === name).searches.flatMap((s) => s.cards.map((c) => c.cardmarket_id)), guide = new Map([[4, WORTH]]);
  eq("Base Set's Charizard is a holo rare, and is looked up with the valuable cards", [has(passesFor("Base Set", run(1, 6, "Holo Rare"), { guide }), VALUABLE), has(passesFor("Base Set", run(1, 6, "Holo Rare"), { guide }), "ordinary copies")], [[4], [1, 2, 3, 5, 6]]);
  const held = new Map([[1, { pence: 500, uk_used: 6, looked_at: ago(2) }], [2, { pence: 500, uk_used: 6, looked_at: ago(6) }], [3, { pence: 500, uk_used: 2, looked_at: ago(1) }]]);
  eq("a valuable card with a good price from the last few days is left out", has(passesFor("Lost Origin", run(1, 3, "Ultra Rare"), { held, now }), VALUABLE), [2, 3]);
  const kept = { id: 7, q: "x", uk_pence: 1000, looked_at: ago(8) }, found = { pence: 1100, used: 6 };
  eq("its price goes on the card's own row, down as last night's", handOn(kept, found, "Lost Origin", now), { id: 7, q: "x", pence: 1100, used: 6, uk_pence: 1100, uk_used: 6, looked_at: "2027-01-19T23:59:59.000Z" });
  eq("but not a recent one's, a thin one, one far from what we had, an old set's or a card we don't keep", [handOn({ ...kept, looked_at: ago(1) }, found, "Lost Origin", now), handOn(kept, { ...found, used: 4 }, "Lost Origin", now), handOn(kept, { ...found, pence: 3000 }, "Lost Origin", now), handOn(kept, found, "Jungle", now), handOn(undefined, found, "Lost Origin", now)], [null, null, null, null, null]);
  eq("the Studio knows that look had no slabs in it", [rawOnly(handOn(kept, found, "Lost Origin", now).looked_at), rawOnly(ago(1))], [true, false]);
  eq("and the tracker doesn't count it as one of today's", leftToday(new Map([[7, handOn(kept, found, "Lost Origin", now)]]), 260, now), 260);
  const sale = (title) => ({ title, itemPricePence: 500, _source: { itemId: title, endedAt: "x" } }), jungle = { name: "Flareon", number: "19", set: "Jungle", rarity: "Rare" };
  eq("a 1st Edition isn't the ordinary copy", salesOf(jungle, 64, ["Flareon 19/64 Jungle", "Flareon 19/64 Jungle 1st Edition", "Flareon 19/64 First Edition Jungle"].map(sale)).plain.length, 1);
  eq("every 30th Celebration card is a holo", Object.keys(salesOf({ name: "Oddish", number: "001", set: "30th Celebration", rarity: "Common" }, 128, [sale("Oddish 001/128 30th Celebration Holo")])), ["plain"]);

  // A month of it on the plan we have, with the daily posts and about what visitors use.
  const DAY = 86400000, start = Date.parse("2027-01-13T06:40:00Z"), reset = Date.parse("2027-02-12T19:46:00Z"), todo = plans.flatMap((p) => p.passes.map((x) => ({ set: p.set, pass: x.name, searches: x.searches.length }))), runs = [];
  let left = 10000;
  const rest = [];
  for (let d = 0, at = start; d < 30; d++, at += DAY) {
    const allowed = ours({ left, resetAt: new Date(reset).toISOString() }, DAILY_LIMIT, at), { picked } = dueSweeps(todo, runs, Math.floor(allowed * 0.7), at), used = picked.reduce((n, t) => n + t.searches, 0);
    picked.forEach((t) => runs.push({ set_name: t.set, pass: t.pass, failed: 0, done_at: new Date(at).toISOString() }));
    rest.push(allowed - used); left -= allowed + 30;
  }
  const newest = new Map(runs.map((r) => [`${r.set_name}|${r.pass}`, Date.parse(r.done_at)])), end = start + 29 * DAY;
  eq("a month of it: every valuable card inside nine days, most of the rest done, and it never runs out", [todo.filter((t) => t.pass === VALUABLE && t.searches && !(end - newest.get(`${t.set}|${t.pass}`) < 9 * DAY)).length, todo.filter((t) => t.searches && newest.has(`${t.set}|${t.pass}`)).length / todo.filter((t) => t.searches).length > 0.85, left >= 0, Math.min(...rest) >= 60], [0, true, true, true]);
  const job = readFileSync(new URL("./sweep-set.mjs", import.meta.url), "utf8");
  eq("none of it starts before the month's lookups do", [FULL_FROM, /const full = args\.includes\("--full"\) \|\| new Date\(\)\.toISOString\(\)\.slice\(0, 10\) >= FULL_FROM;/.test(job), /if \(args\.includes\("--full"\) && !dry\) stop/.test(job)], ["2027-01-13", true, true]);
}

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
const kept = job.slice(job.indexOf("async function keep("), job.indexOf("const showPlan"));
  eq("prices are kept in one place", [[...job.matchAll(/upsert\("(\w+)"/g)].map((m) => m[1]), [...kept.matchAll(/upsert\("(\w+)"/g)].length], [["swept_sales", "sold_cards", "sold_sales", "swept_prices", "swept_gauges", "swept_gauges"], 5]);
  eq("and only when asked", /if \(save\) await keep\(/.test(job) && job.match(/await keep\(/g).length === 1, true);
  eq("a price is only kept for a card that was searched for", /answered\.has\(`\$\{printing\}\|\$\{id\}`\)/.test(kept), true);
  eq("half a set is never written down as done", /if \(whole\) await call\("sweep_runs"/.test(kept), true);
  eq("a shop's stamped copy, a sealed one and a lot are nobody's", ["Pokémon TCG Lechonk 155/198 Pokémon Center Exclusive Stamped", "Lechonk 154/198 GameStop Exclusive Promo", "5 Lechonk 154/198 Reverse Holo Scarlet and Violet", "x3 Lechonk 155/198", "Lechonk 155/198 Reverse Holo", "Pokemon 151 Lechonk 155/198", "Pokemon 2023 Lechonk 155/198"].map((t) => anotherThing(t, "Lechonk")), [true, true, true, true, false, false, false]);
  eq("nor a misprint, a play set or a professor's copy", ["Gholdengo 067/091 Paldean Fates Holo Rare Inverted Back miscut", "Play Set Gholdengo 067/091", "Error Card - Gholdengo 067/091", "Gholdengo 067/091 Professor Program"].map((t) => anotherThing(t, "Gholdengo")), [true, true, true, true]);
  const honedge = (title, rarity = "Common") => Object.keys(salesOf({ name: "Honedge", number: "131", rarity }, 182, [{ title, itemPricePence: 1, _source: { itemId: "1", endedAt: "x" } }]));
  eq("a holo common is a shop's own copy", [honedge("Honedge Holo - 131/182 - Paradox Rift"), honedge("Honedge 131/182 Non Holo"), honedge("Honedge 131/182 Reverse Holo"), honedge("Honedge Holo 131/182", "Rare"), honedge("Honedge Cosmo Holo 131/182")], [[], ["plain"], ["reverse"], ["plain"], ["cosmos"]]);
  eq("nor a lot, a swirl, a print, a damaged one or a Korean one", ["White Flare Reverse Holo 25-Card Lot Vanillite 027/086 Mienfoo", "Vanillite 027/086 + 3  cards", "Vanillite 027/086 Holo Near Mint + Others", "SWIRL Vanillite 027/086", "Vanillite 027/086 Extended Art Print A4", "Vanillite 027/086 Damaged", "Vanillite 027/086 Pokemon Day 2025", "Vanillite 027/086 Korean"].map((t) => anotherThing(t, "Vanillite")), Array(8).fill(true));
  eq("but the word card is no lot", ["Pokemon 151 Card Vanillite 027/165", "Vanillite 027/086 Card", "Vanillite 027/086 Pokemon Card * New *"].map((t) => anotherThing(t, "Vanillite")), [false, false, false]);
  eq("unless it's the card's own name", anotherThing("Pokemon Center Lady 185/165 151 Reverse", "Pokemon Center Lady"), false);
  eq("a price goes when its sales do", [/swept_prices\?printing=eq/.test(kept), /seen\.has\(r\.item_id\) && !sales\.has/.test(kept)], [true, true]);
  const track = readFileSync(new URL("./track-sold.mjs", import.meta.url), "utf8"), flow = readFileSync(new URL("../.github/workflows/track-sold.yml", import.meta.url), "utf8");
  eq("the sweep takes its share of the day and the tracker what is left", [/Math\.min\(Math\.floor\(allowed \* \(full \? FULL_SHARE : 0\.5\)\), leftToday\(looked, allowed\)\) - used\)/.test(job), /ours\(left, DAILY_LIMIT\)\) - sweptToday\)/.test(track), flow.indexOf("sweep-set.mjs --due") > 0 && flow.indexOf("sweep-set.mjs --due") < flow.indexOf("node scripts/track-sold.mjs")], [true, true, true]);
  eq("and it checks it can keep them before a lookup is spent", job.indexOf("067_swept_prices.sql") < job.indexOf("await lookups(BASE)"), true);
  eq("it reads what is left by the name the site gives it", /left\?\.usage\?\.left/.test(job) && /left: remaining/.test(readFileSync(new URL("../apps/public/lib/budget.js", import.meta.url), "utf8")), true);
  eq("and stops at once if the site doesn't know the option", job.indexOf("json.ukOnly !== true") > 0 && job.indexOf("json.ukOnly !== true") < job.indexOf("pot.push"), true);
}
console.log(failures ? `✗ ${failures} of ${ran} shared search checks failed` : `✓ ${ran} shared search checks`);
process.exit(failures ? 1 : 0);
