/** Set pages: which cards are ranked, and mostly which must not be. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MAX_AGE_DAYS, MIN_RANKED, TOP, indexRow, setBoard } from "../apps/public/lib/set-board.js";
import { setShareFields } from "../apps/public/lib/set-share.js";

const now = Date.parse("2026-12-28T12:00:00Z"), ago = (d) => new Date(now - d * 86400000).toISOString();
const item = (id, pence, over = {}) => ({ id, q: `Card ${id}`, name: `Card ${id}`, number: String(id), pence, image: null, rarity: null, ...over });
const look = (pence, used = 20, over = {}) => ({ pence, used, uk_pence: null, uk_used: 0, kept: used, looked_at: ago(1), ...over });
const board = (rows, looks) => setBoard(rows, new Map(Object.entries(looks).map(([k, v]) => [Number(k), v])), now);
const ids = (xs) => xs.map((c) => c.id);
const five = Object.fromEntries([1, 2, 3, 4, 5].map((i) => [i, look(6000 - i * 1000)])), rows = [1, 2, 3, 4, 5].map((i) => item(i, 6000 - i * 1000));

// eBay sets the order, whatever Cardmarket thinks.
assert.deepEqual(ids(board(rows, { ...five, 5: look(9000) }).top), [5, 1, 2, 3, 4]);
assert.equal(board(rows, five).ready, true);
assert.equal(board(rows, { 1: five[1], 2: five[2] }).ready, false, `under ${MIN_RANKED} is not a ranking`);
assert.equal(board([], {}).ready, false);

// The prices that must not be ranked, on a card worth having in the list.
for (const [why, bad] of Object.entries({
  "one sale": look(8000, 1), "two sales": look(8000, 2), "no price": look(null, 0), "matched on the name alone": look(8000, 20, { kept: 0 }),
  "too old": look(8000, 20, { looked_at: ago(MAX_AGE_DAYS + 1) }), "Treecko: £1,560 on 3 sales against £127": look(100000, 3), "far too low on 4 sales": look(1000, 4)
})) {
  const b = board([item(9, 8000), ...rows], { ...five, 9: bad });
  assert.ok(!ids(b.top).includes(9), `${why} was ranked`);
  assert.deepEqual(ids(b.waiting), [9], `${why} was dropped without a word`);
  assert.equal(b.unsure, true, `${why}: the page can't say what is top`);
}
assert.ok(ids(board([item(9, 8000), ...rows], { ...five, 9: look(30000, 12) }).top).includes(9), "a big gap on plenty of sales is a real price");
assert.equal(board(rows, five).unsure, false);

// Quaxly: £1.96 came 20th in Surging Sparks, under cards nobody had looked up.
{
  const b = board([...rows, item(6, 2000), item(7, 807)], { ...five, 6: look(196, 5) });
  assert.ok(!ids(b.top).includes(6)); assert.deepEqual(ids(b.more), [6]); assert.deepEqual(ids(b.waiting), [], "never looked up isn't 'too few sales'");
}
// Base Set: Cardmarket's averages have 1st Editions in them, so an £83 guide there is about £8 here.
{
  const base = Object.fromEntries([1, 2, 3, 4, 5].map((i) => [i, look((6 - i) * 1000)]));
  assert.equal(board([...[1, 2, 3, 4, 5].map((i) => item(i, (6 - i) * 10000)), item(6, 8300)], base).top.length, 5);
}
// Listed twice at Cardmarket, one place here. And no more than twenty.
assert.equal(board([...rows, item(8, 4900, { q: "Card 1" })], { ...five, 8: look(5000) }).top.filter((c) => c.q === "Card 1").length, 1);
{
  const many = Array.from({ length: 30 }, (_, i) => item(i + 1, 10000 - i * 100)), b = board(many, Object.fromEntries(many.map((x) => [x.id, look(x.pence)])));
  assert.equal(b.top.length, TOP); assert.equal(b.more.length, 10);
  assert.equal(b.totalPence, b.top.reduce((n, c) => n + c.pence, 0));
  const row = indexRow({ slug: "a", name: "A" }, b);
  assert.deepEqual([row.priced, row.totalPence, row.top.q], [TOP, b.totalPence, "Card 1"]);
  const f = setShareFields({ set: { name: "A" }, cards: b.top, ranked: true, now: new Date(now) });
  assert.equal(f.basis, "5 of the top 20"); assert.match(f.stamp, /28 Dec/);
}
// Base Set, 29 Dec 2026: cards but no ranking was a 404. Priced first, then what it's likely made of.
{
  const b = board(rows, { 3: five[3] });
  assert.equal(b.ready, false); assert.deepEqual([...b.top, ...b.more, ...b.unpriced].map((c) => c.id), [3, 1, 2, 4, 5]);
}
// The UK's count beside the UK's price.
assert.equal(board(rows, { ...five, 1: look(5000, 40, { uk_pence: 5000, uk_used: 12 }) }).top[0].used, 12);

const read = (f) => readFileSync(new URL(`../apps/public/${f}`, import.meta.url), "utf8"), page = read("app/set/[slug]/page.js"), view = read("app/set/[slug]/view.js");
for (const f of ["app/set/[slug]/page.js", "app/set/[slug]/view.js", "app/sets/sets-view.js", "lib/set-board-store.js", "app/set/[slug]/share.png/route.js"]) assert.ok(!/api\/price|fetchSold|soldcomps\.js/.test(read(f)), `${f} could spend a lookup`);
assert.match(page, /<b>European average<\/b> is Cardmarket&rsquo;s/, "the other kind of price has to say so");
assert.match(read("app/set/[slug]/SetCards.js"), /guide: \(\) => "European average"/, "and on the card itself, not only behind the i");
assert.match(view, /if \(!ours\) throw err/, "a failed read must never be a 404");
for (const f of ["app/set/[slug]/page.js", "app/sets/page.js", "lib/set-share.js", "app/ItemPages.js", "app/pokemon/page.js", "app/artist/[slug]/page.js", "app/wishlist/Wishlist.js", "app/market/cards/page.js", "lib/market/posts.js"]) assert.ok(!/dearest/i.test(read(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "")), `${f}: say "most expensive"`);
assert.match(read("app/sitemap.js"), /loadSetIndex/);
assert.match(view, /never a 404/); assert.match(page, /set\.thin \? \{ robots: [^}]+\} \} : \{ alternates/, "a canonical or a noindex, never both");
console.log("set pages: ranked on eBay UK sold prices with three sales or more, what we can't price is named, and nothing here spends a lookup.");
