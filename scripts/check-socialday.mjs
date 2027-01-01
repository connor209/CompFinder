/**
 * Which cards the daily posts pick, and when they refuse to post.
 *
 *   node scripts/check-socialday.mjs      (or: npm run check)
 */
import { EXPLAINERS } from "../tools/social/explainers.mjs";
import { daySet } from "../tools/social/templates.mjs";
import { altsFor } from "../tools/social/meta.mjs";
import { ALTS, CAPTIONS, pokemonTags, setTag, tagLine } from "../tools/social/words.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONFIG } from "../tools/social/config.mjs";
import { addDays, chase, choices, facts, londonDay, londonTime, pickDay, pictureOk, rawOrGraded, redraw, rotation, spread, thisOrThat, tonight, whatItBuys } from "../tools/social/pick.mjs";

const DAY = "2026-12-28", ASOF = "2026-12-27", FRESH = "2026-12-28T02:10:00Z", H = 3600000;
let n = 0;
const item = (id, over = {}) => ({ id, q: `Card ${id}`, name: `Card ${id}`, number: String(id), set_name: "New Set", set_slug: "new-set", rarity: "Rare", image: `https://assets.tcgdex.net/en/sv/sv99/${id}/low.webp`, released: "2026-06-01", pence: 1000, ...over });
/** One sale a day going back from `back` days ago. */
const sold = (id, pences, { back = 0, uk = true } = {}) => pences.map((pence, i) => ({ card_id: id, item_id: String(++n), sold_on: addDays(ASOF, -back - i), pence, uk }));
const look = (id, at = FRESH) => ({ id, looked_at: at });
const why = (sales, over = {}, opts) => facts(item(1, over), look(1), sales, ASOF, opts).why;

/* -- one card ---------------------------------------------------------------- */
const steady = [1000, 1010, 990, 1000, 1020];
assert.equal(why(sold(1, steady)), null);
const five = facts(item(1), look(1), [...sold(1, steady), ...sold(1, [9000, 9000, 9000], { uk: false }), ...sold(1, [5000], { back: 30 })], ASOF);
assert.deepEqual([five.medianPence, five.sales, five.loPence, five.hiPence, five.lastPence], [1000, 5, 990, 1020, 1000], "UK sellers only, inside 30 days");
assert.deepEqual(five.strip.at(-1), { pence: 1000, on: ASOF }, "each sale keeps its day, for Previous sales");
assert.match(why(sold(1, [1000, 1000, 1000])), /only 3 UK sales/);
assert.match(why(sold(1, [2250, 2300, 19500, 22000, 22495])), /too far apart/, "Sylveon ex 156: another printing in with it");
assert.match(why([...sold(1, [3000, 3000, 3100, 3000, 3000]), ...sold(1, [1700, 1700, 1700, 1700], { back: 31 })]), /moved 76% in a week on 5 sales/, "a jump on thin sales");
assert.match(why(sold(1, steady), { image: null }), /no picture/);
assert.match(why(sold(1, steady), {}, { noPicture: new Set([1]) }), /no picture/);
assert.equal(facts(item(1), null, sold(1, steady), ASOF).why, "not looked up yet");
assert.equal(pictureOk({ number: "155", image: "https://assets.tcgdex.net/en/sv/sv08.5/156/low.webp" }), false, "the next card's picture");
assert.equal(pictureOk({ number: "1", image: "https://assets.tcgdex.net/en/sv/sv08.5/001/low.webp" }), true);
assert.equal(pictureOk({ number: "TG12", image: "https://assets.tcgdex.net/en/swsh/swsh9/TG12/low.webp" }), true);
const twoLast = facts(item(1), look(1), [...sold(1, steady), ...sold(1, [1500])], ASOF);
assert.equal(twoLast.lastPence, null, "two sales on the last day: we don't know which was last, so we don't say");
assert.equal(facts(item(1), look(1), [...sold(1, steady), { card_id: 1, item_id: "x", sold_on: DAY, pence: 7777, uk: true }], ASOF).hiPence, 1020, "today isn't over");
assert.equal(spread([]), 0);

/* -- London ------------------------------------------------------------------ */
assert.equal(new Date(londonTime("2026-07-01", "08:00")).toISOString(), "2026-07-01T07:00:00.000Z");
assert.equal(new Date(londonTime("2026-12-28", "08:00")).toISOString(), "2026-12-28T08:00:00.000Z");
assert.equal(londonDay(Date.parse("2026-06-30T23:30:00Z")), "2026-07-01");

/* -- top 5 ------------------------------------------------------------------- */
const ids = Array.from({ length: 12 }, (_, i) => i + 1), set = ids.map((id) => item(id, { pence: 5000 - id * 100 }));
const pay = (id) => 5000 - id * 300, base = { day: DAY, items: set, looks: ids.map((id) => look(id)), sales: ids.flatMap((id) => sold(id, Array(5).fill(pay(id)))) };
const good = pickDay(base);
assert.deepEqual(good.top.cards.map((c) => c.id), [1, 2, 3, 4, 5]);
assert.equal(good.top.asOf, ASOF);
const without = (id, rows) => pickDay({ ...base, sales: [...base.sales.filter((s) => s.card_id !== id), ...rows] });
assert.match(without(2, sold(2, [9000])).held.top, /Card 2 2 might belong in it, but only 1 UK sale/, "a card that could rank holds the whole post");
assert.match(without(2, sold(2, [500, 500, 6000, 6000, 6000])).held.top, /too far apart/);
assert.match(without(3, []).held.top, /Card 3/, "no sales at all: Cardmarket says it could rank");
assert.ok(without(12, []).top === null || without(12, []).top.cards.length === 5);
assert.ok(pickDay({ ...base, items: set.map((x) => (x.id === 12 ? { ...x, pence: 100 } : x)), sales: base.sales.filter((s) => s.card_id !== 12) }).top, "one that couldn't rank doesn't hold it");
assert.match(pickDay({ ...base, looks: ids.map((id) => look(id, "2026-12-26T02:00:00Z")) }).held.top, /no set was looked up/, "stale prices never go out");
assert.match(pickDay({ ...base, looks: ids.map((id) => look(id, id === 1 ? "2026-12-26T02:00:00Z" : FRESH)) }).held.top, /over 36 hours old/, "one stale card that could rank holds it too");
const spare = ids.map((id) => item(id + 100, { set_name: "Older Set", set_slug: "older-set", released: "2025-06-01", pence: 5000 - id * 100 }));
const two = { ...base, items: [...set, ...spare], looks: [...base.looks, ...spare.map((x) => look(x.id))], sales: [...base.sales.filter((s) => s.card_id !== 1), ...spare.flatMap((x) => sold(x.id, Array(5).fill(pay(x.id - 100))))], history: [{ day: "2026-12-01", payload: {} }] };
assert.deepEqual([pickDay(two).top.set, pickDay(two).passedOver.length], ["Older Set", 1], "the set standing by steps in, and the day says why");

/* -- the rotation ------------------------------------------------------------- */
const sets = (slug, released, name = slug) => ids.map((i) => item(Math.random(), { set_slug: slug, set_name: name, released }));
const shelf = [...sets("a", "2026-06-01"), ...sets("b", "2025-06-01"), ...sets("old", "2020-02-02"), ...sets("p", "2025-01-01", "SV Black Star Promos"), ...sets("future", "2027-02-01"), ...sets("base-set", "1999-01-09"), item(9e6, { set_slug: "tiny", released: "2026-01-01" })];
const past = (day, setSlug) => ({ day, payload: { top: { setSlug } } }), order = (h, d = DAY) => rotation(shelf, h, d).map((s) => s.slug);
assert.deepEqual(order([past("2026-01-01", "zz")]), ["a", "b"], "last three years, not promos, not tiny, not unreleased");
assert.deepEqual(order([past("2026-12-20", "a")]), ["b"], "not again inside 14 days");
assert.deepEqual(order([past("2026-12-01", "a")]), ["b", "a"], "longest since comes first");
assert.deepEqual(order([past("2026-01-01", "zz")], "2026-12-27"), ["base-set", "a", "b"], "a vintage set on a Sunday");
const wizards = [...shelf, ...sets("jungle", "1999-06-16")], sunday = (d) => tonight(wizards, [past("2026-01-01", "zz")], new Map(), d, Date.parse(`${d}T02:00:00Z`)).sets.map((s) => s.slug);
assert.deepEqual([sunday("2026-12-27").length, sunday("2026-12-27")[1]], [2, "a"], "the one standing by on a Sunday is modern");
assert.notEqual(sunday("2026-12-27")[0], sunday("2027-01-03")[0], "and a different vintage set next Sunday");
assert.notEqual(order([])[0], order([], "2026-12-29")[0], "nothing saved yet: still a different set each day");
assert.deepEqual(order([past(DAY, "a")]), order([]), "made again on the first day: the same set, not a new one");

/* -- what is looked up at night ------------------------------------------------ */
const now = Date.parse("2026-12-28T02:00:00Z"), state = (at) => new Map([[1, { looked_at: at }]]);
assert.equal(tonight(set, [], new Map(), DAY, now).today.length, 12);
assert.equal(tonight(set, [], state("2026-12-27T06:45:00Z"), DAY, now).today.length, 11, "yesterday morning's is still good at 16:00, so it isn't bought twice");
assert.equal(tonight(set, [], state("2026-12-26T06:45:00Z"), DAY, now).today.length, 12);
assert.equal(tonight(set, [], new Map(), DAY, londonTime(DAY, "17:00")).today.length, 0, "too late to matter");
assert.equal(chase(Array.from({ length: 50 }, (_, i) => item(i + 1)), "new-set").length, CONFIG.cardsPerSet);
assert.ok(CONFIG.cardsPerSet * CONFIG.setsPerNight <= 60, "sixty lookups a night out of 260");

/* -- movers -------------------------------------------------------------------- */
const inWeek = (id, pence, count, back) => Array.from({ length: count }, (_, i) => sold(id, [pence], { back: back + (i % 7) })).flat();
const week = (id, was, nowP, count = 8) => [...inWeek(id, nowP, count, 0), ...inWeek(id, was, count, 7)];
const move = (rows) => pickDay({ day: DAY, items: ids.map((i) => item(i)), looks: ids.map((id) => look(id)), sales: rows });
const six = [week(1, 1000, 1200), week(2, 1000, 1300), week(3, 1000, 1100), week(4, 1000, 900), week(5, 1000, 700), week(6, 1000, 800)].flat();
assert.deepEqual([move(six).moves.up.map((c) => c.id), move(six).moves.down.map((c) => c.id)], [[2, 1, 3], [5, 6, 4]]);
const twin = pickDay({ day: DAY, items: [...ids.map((i) => item(i)), item(50, { q: "Card 5" })], looks: [...ids, 50].map((id) => look(id)), sales: [...six, ...week(50, 1000, 700)] });
assert.deepEqual(twin.moves.down.map((c) => c.id), [5, 6, 4], "Mew 53/108, listed twice by Cardmarket, was two of the three fallers");
assert.match(move([...six.filter((s) => s.card_id !== 4), ...week(4, 1000, 900, 7)]).held.movers, /only 3 up and 2 down/, "seven sales in a week isn't enough");
assert.equal(move([...six, ...week(7, 1000, 1020), ...week(8, 300, 450)]).moves.up.some((c) => c.id > 6), false, "2% isn't a move, and pennies aren't news");

for (let i = 1; i < 7; i++) {
  const other = addDays(DAY, i), r = pickDay({ day: other, items: ids.map((x) => item(x)), looks: ids.map((id) => look(id, `${other}T02:10:00Z`)), sales: six.map((s) => ({ ...s, sold_on: addDays(s.sold_on, i) })) });
  assert.deepEqual([r.moves, r.held.movers, r.captions.movers], [null, undefined, undefined], `${other}: movers are Mondays only, and a day off isn't a held post`);
}

/* -- the three that share 13:30 with Movers ---------------------------------------- */
{
  const c = (id, p, o = {}) => ({ id, q: `q${id}`, name: `Card ${id}`, setSlug: `s${id}`, medianPence: p, sales: 10, ...o });
  const slab = (grade, pences, o = {}) => pences.map((pence) => ({ card_id: 1, company: "PSA", grade, printing: "plain", special: false, first: false, uk: true, pence, sold_on: ASOF, ...o }));
  const nine = slab(9, Array(5).fill(2000)), ten = slab(10, Array(5).fill(6000)), g = (slabs, card = c(1, 1500)) => rawOrGraded([card], slabs, ASOF).post;
  assert.deepEqual([g([...nine, ...ten]).nine, g([...nine, ...ten]).ten], [{ pence: 2000, sales: 5 }, { pence: 6000, sales: 5 }]);
  for (const [bad, text] of [[[...nine, ...ten.slice(1)], "four sales isn't enough"], [[...nine, ...slab(10, [2100, 2100, 6000, 9000, 9000])], "too far apart"], [[...slab(9, Array(5).fill(7000)), ...ten], "a 9 over a 10"], [[...slab(9, Array(5).fill(1400)), ...ten], "a 9 under raw"],
    ...[{ uk: false }, { company: "ACE" }, { printing: "reverse" }, { special: true }, { first: true }, { sold_on: addDays(ASOF, -91) }, { sold_on: DAY }].map((o) => [[...nine, ...slab(10, Array(5).fill(6000), o)], JSON.stringify(o)])]) assert.equal(g(bad), undefined, text);

  const lot = [c(1, 900), c(2, 500), c(3, 300), c(4, 290), c(5, 1100, { sales: 50 }), c(6, 50, { sales: 99 })], b = whatItBuys(lot, 2000, ASOF).post;
  assert.deepEqual([b.cards.map((x) => x.id), b.totalPence], [[1, 2, 3, 4], 1990], "most expensive first, just under, and no 50p filler");
  assert.equal(b.totalPence, b.cards.reduce((t, x) => t + x.medianPence, 0));
  assert.match(whatItBuys(lot.map((x) => ({ ...x, setSlug: "one" })), 2000, ASOF).why, /just under £20/, "not four from one set");

  const p = (...cs) => thisOrThat(cs, ASOF).post?.cards.map((x) => x.id);
  assert.deepEqual(p(c(1, 5000), c(2, 5100), c(3, 9000)), [1, 2]);
  assert.equal(p(c(1, 5000), c(2, 5200)), undefined, "4% apart isn't the same money"); assert.equal(p(c(1, 5000), c(2, 5000, { name: "Card 1" })), undefined);

  // A whole day: the day's own post, a rested card, and another kind stepping in.
  const on = (day, o = {}) => { const k = Math.round((Date.parse(day) - Date.parse(DAY)) / 86400000); return pickDay({ day, items: ids.map((i) => item(i, { set_slug: `s${i}`, set_name: `Set ${i}` })), looks: ids.map((i) => look(i, `${day}T02:10:00Z`)), sales: ids.flatMap((i) => sold(i, Array(9).fill(4000 + (i >> 1) * 400), { back: -k })), ...o }); };
  const thu = on("2026-12-31"); assert.ok(thu.pair && !thu.grades && !thu.budget && thu.captions.pair && thu.held.pair === undefined, "Thursday is This or that");
  const wed = on("2026-12-30"); assert.ok(wed.pair && wed.held.grades && !wed.held.budget, "no graded sales: said so, and another takes the time");
  const again = on("2026-12-31", { history: [{ day: "2026-12-24", payload: { pair: thu.pair } }] }); assert.ok(!again.pair?.cards.some((x) => thu.pair.cards.some((y) => y.q === x.q)), "a card rests");
  assert.ok(!thu.pair.cards.some((x) => [thu.comp?.q, thu.guess?.q, thu.quiz?.q].includes(x.q)), "not twice in a day");
  assert.equal(CONFIG.midday.filter((k) => k === "movers").length, 1); assert.equal(CONFIG.midday[1], "movers");
}

/* -- comp of the day, and higher or lower --------------------------------------- */
const single = (id, p, last, slug) => ({ i: item(id, { set_slug: slug, set_name: slug }), s: sold(id, [last, ...Array(8).fill(p)]) });
const four = [single(21, 9000, 9100, "s1"), single(22, 8000, 9000, "s2"), single(23, 3000, 2700, "s3"), single(24, 9900, 5000, "s4")];
const some = (history = [], rows = four) => pickDay({ day: DAY, items: rows.map((x) => x.i), looks: rows.map((x) => look(x.i.id)), sales: rows.flatMap((x) => x.s), history });
assert.equal(some().comp.id, 24);
assert.deepEqual([some().quiz.id, some().quiz.linePence, some().quiz.lastPence], [22, 8000, 9000], "clearly above, not £1 above, and not by so much it's given away");
assert.equal(some([{ day: "2026-12-10", payload: { comp: { q: "Card 24" } } }]).comp.id, 21, "not the same card inside a month");
assert.equal(some([{ day: "2026-12-26", payload: { comp: { id: 1, setSlug: "s4" } } }]).comp.id, 21, "nor the same set inside three days");
assert.equal(some([], [...four.slice(0, 3), { i: four[3].i, s: [...sold(24, [9800, ...Array(8).fill(9900)]), ...sold(24, [29000], { back: 12 })] }]).comp.id, 21, "Umbreon VMAX 215 at a £1,102 median with a £2,926 sale in its chart");
const asked = { id: 5, name: "Eevee ex", linePence: 9499, lastPence: 10999 };
assert.deepEqual(some([{ day: "2026-12-27", payload: { quiz: asked } }]).answer, asked, "answered with the figures it was asked with");
assert.match(pickDay({ day: DAY, items: [], looks: [], sales: [], asked: false, history: [{ day: "2026-12-27", payload: { quiz: asked } }] }).held.answer, /wasn't posted/, "no answer to a question nobody was asked");
assert.match(some([{ day: "2026-12-26", payload: { quiz: asked } }]).held.answer, /no question yesterday/);
for (const text of Object.values(some([{ day: "2026-12-27", payload: { quiz: asked } }]).captions)) assert.ok(!/undefined|NaN|null|—|dearest|circle back/i.test(text), text);
assert.ok(!some().captions.quiz.includes("90.00"), "the question doesn't give the answer away");
assert.deepEqual(Object.keys(pickDay({ day: DAY, items: [], looks: [], sales: [] }).held).sort(), ["answer", "comp", "guess", "movers", "quiz", "top"], "with no data every post is held");

/* -- drawing one again ----------------------------------------------------------- */
{
  const day = some(), rows = four.flatMap((x) => x.s), old = { ...day, quiz: { ...day.quiz, strip: day.quiz.strip.map(({ pence }) => ({ pence })) } }, r = redraw(old, "quiz", rows).day;
  assert.deepEqual([r.quiz, r.captions, r.comp, r.top], [day.quiz, { quiz: day.captions.quiz }, null, null], "the same card, figures and words, with each sale's day, and nothing else");
  assert.match(redraw(old, "quiz", rows.slice(0, -1).filter((s) => s.pence !== 9000)).why, /sales have changed/);
  for (const [d, slot] of [[old, "top"], [null, "quiz"], [{ ...old, quiz: null }, "quiz"]]) assert.match(redraw(d, slot, rows).why, /no saved/);
}

/* -- guess the price ------------------------------------------------------------ */
{
  for (const p of [2000, 2099, 2450, 102519]) for (let s = 0; s < 24; s++) {
    const { right, options } = choices(p, s);
    assert.ok(options[right] === p && options[0] < options[1] && options[1] < options[2], "in order, with the right one among them");
    assert.equal(new Set(options.map((o) => o % 100)).size, 1, "the pence never give it away");
  }
  assert.deepEqual([0, 1, 2].map((s) => choices(5000, s).right), [0, 1, 2], "and nor does the place");
  const calm = (id, p, k = 8, extra = []) => ({ i: item(id, { set_slug: `g${id}`, set_name: `g${id}` }), s: sold(id, [...Array(k).fill(p), ...extra]) });
  const only = (rows, history) => some(history, rows), g = (rows, history) => only(rows, history).guess;
  // Card 30 is Comp of the Day, so it can't also be the question.
  const lot = [calm(30, 90000), calm(31, 5000, 20), calm(32, 9000, 9)];
  assert.deepEqual([only(lot).comp.id, g(lot).id], [30, 31], "the most money changed hands for it");
  assert.equal(g(lot, [{ day: "2026-12-10", payload: { guess: { q: "Card 31" } } }]).id, 32, "not the same card inside a month");
  assert.equal(g([lot[0], calm(31, 5000, 20, [8000]), lot[2]]).id, 32, "one sale near a wrong answer: somebody could say they were right");
  assert.equal(g([lot[0], calm(31, 5000, 7)]), null, "seven sales isn't enough"); assert.match(only([lot[0], calm(33, 1900, 20)]).held.guess, /8 UK sales/);
  const c = g(lot); for (const [i, o] of c.options.entries()) assert.ok(i === c.right || o < c.loPence || o > c.hiPence, "a wrong answer is a price nobody paid");
  const said = only(lot).captions.guess; for (const o of c.options) assert.ok(said.includes((o / 100).toFixed(2))); assert.ok(!/median|undefined|—/.test(said));
  assert.deepEqual(only(lot).quiz?.id === c.id, false);
}

/* -- the words: searchable, and tagged --------------------------------------------- */
{
  const c = (name, set, number = "1/100", o = {}) => ({ name, set, number, lastPence: 1000, medianPence: 1100, nowPence: 1200, sales: 9, pct: 0.216, options: [500, 1100, 2200], ...o }), tags = (s) => s.match(/#\w+/g) || [];
  const drag = c("Mega Dragonite ex", "Ascended Heroes"), top = { set: "Delta Reign", cards: ["Mega Rayquaza ex", "Raikou ex", "Mew", "N", "Pikachu"].map((n, i) => c(n, "Delta Reign", `${i + 1}`)) };
  const moves = { up: [c("Mew VMAX", "Fusion Strike"), c("Gengar", "Fossil"), c("N", "Jungle")], down: [c("N", "Noble Victories", "101/101", { pct: -0.168 }), c("Pikachu", "Jungle", "1", { pct: -0.1 }), c("Salamence ex", "Dragon", "2", { pct: -0.1 })] };
  const all = { comp: CAPTIONS.comp(drag), guess: CAPTIONS.guess(drag), top: CAPTIONS.top(top), movers: CAPTIONS.movers(moves), grades: CAPTIONS.grades({ ...drag, nine: { pence: 2000, sales: 5 }, ten: { pence: 9000, sales: 5 } }), budget: CAPTIONS.budget({ budgetPence: 2000, totalPence: 1990, cards: [drag, ...moves.up] }), pair: CAPTIONS.pair({ cards: [drag, moves.up[0]] }) };
  for (const [k, s] of Object.entries(all)) {
    const first = s.split(/[.?!](?:\s|$)/)[0]; assert.match(first, /Pokémon card/, k); assert.match(first, /UK/, k);
    assert.ok(tags(s).length <= 5 && new Set(tags(s)).size === tags(s).length, k); assert.match(s, /\n\n#PokemonTCG #PokemonCards #PokemonCardsUK( #\w+)*$/, "the hashtags are last, on their own line"); assert.ok(!/undefined|NaN|—|#fyp|#viral/i.test(s), s);
  }
  assert.deepEqual(tags(all.guess).slice(3), ["#Dragonite", "#AscendedHeroes"]);
  assert.match(all.movers, /Mew VMAX \(Fusion Strike 1\/100\) is up 22% and N \(Noble Victories 101\/101\) is down 17%/, "rounded as the picture rounds it");
  assert.deepEqual(tags(all.movers).slice(3), ["#Mew", "#NobleVictories"], "a trainer has no Pokémon, so its set stands in");
  assert.deepEqual(tags(all.top).slice(3), ["#DeltaReign", "#PokemonCollector"]);
  assert.ok(!/Rayquaza/i.test(all.top + ALTS.top(top)[0]), "number 1 is kept for the last picture");
  // A digits-only hashtag isn't one, and "Jungle" is about jungles.
  assert.deepEqual(["151", "Jungle", "Scarlet & Violet", "Pokémon GO", "Champion's Path", ""].map(setTag), ["Pokemon151", "PokemonJungle", "ScarletViolet", "PokemonGO", "ChampionsPath", null]);
  assert.deepEqual(["Nidoran [F]", "Mr. Mime", "Flabébé", "Gengar & Mimikyu GX", "Iris's Fighting Spirit"].map((name) => pokemonTags({ name }).join()), ["Nidoran", "MrMime", "Flabebe", "Gengar,Mimikyu", ""]);
  assert.equal(tagLine("a", "b", "c", "pokemontcg"), "#PokemonTCG #PokemonCards #PokemonCardsUK #a #b");
  for (const e of EXPLAINERS) { assert.match(e.caption.split("\n")[0], /Pokémon/, e.id); assert.equal(tags(e.caption).length, 3); }
  // One description a picture, in the order they are swiped.
  const drawn = daySet({ top, comp: null, moves: null, guess: null, quiz: null, answer: null }).map(([n]) => n).filter((n) => n.startsWith("2-")).sort(), a = ALTS.top(top);
  assert.equal(a.length, drawn.length); drawn.slice(1).forEach((n, i) => assert.ok(a[i + 1].startsWith(`Number ${n.at(-1)}: `), n));
  for (const x of [...a, ...ALTS.comp(drag), ...ALTS.movers(moves), ...EXPLAINERS.flatMap(ALTS.explainer)]) assert.ok(x.length <= 1000 && !/undefined|NaN|—|[[\]]/.test(x), x);
  const row = { slot: "top", caption: all.top, files: a }, day = { alts: { top: a }, captions: { top: all.top } };
  assert.equal(altsFor(row, day), a);
  for (const [r, d] of [[row, {}], [{ ...row, files: ["x"] }, day], [{ ...row, caption: "another day" }, day], [{ ...row, slot: "video" }, day]]) assert.equal(altsFor(r, d), null, "never a description of another card");
}

/* -- the jobs ------------------------------------------------------------------- */
const job = readFileSync(new URL("./build-social-day.mjs", import.meta.url), "utf8"), track = readFileSync(new URL("./track-sold.mjs", import.meta.url), "utf8"), flow = readFileSync(new URL("../.github/workflows/social-day.yml", import.meta.url), "utf8");
assert.ok(!/api\/price|soldcomps_|graph\.facebook/i.test(job), "picking spends no lookups and posts nothing");
assert.ok(/social \? \{ today: forPosts\.today\.slice\(0, Math\.min\(limit, leftToday\(state, allowed\)\)\)/.test(track), "tonight's lookups come out of the day's 260");
assert.ok(/group: track-sold/.test(flow), "never at the same time as the tracker, which spends the same allowance");
assert.ok(CONFIG.staleHours * H > 0);
assert.ok(CONFIG.skipSets.test("30th Celebration") && !CONFIG.skipSets.test("Celebrations"), "never a Top 5 of 30th Celebration: three Mews always win");
console.log("social day: ok");
