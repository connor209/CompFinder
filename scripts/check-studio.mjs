/**
 * The Studio: what a post may hold, who may make one, and where it leads.
 *
 *   node scripts/check-studio.mjs      (or: npm run check)
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BASES, MAX_ITEMS, SHAPES, basisLine, captions, cleanPost, codeFrom, isCode, layout, linkFor, pagesOf, pictureName, problems, underLine } from "../apps/public/lib/studio/post.js";
import { ideasFor, wordsFor } from "../apps/public/lib/studio/ideas.js";
import { artUrl } from "../apps/public/lib/studio/art.js";
import { itemPath, itemSearch } from "../apps/public/lib/market/items-shared.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(join(ROOT, f), "utf8");
let failures = 0, ran = 0;
const ok = (what, pass) => { ran++; if (!pass) { failures++; console.error(`  ${what}`); } };
const eq = (what, got, want) => ok(`${what}: wanted ${JSON.stringify(want)}, got ${JSON.stringify(got)}`, JSON.stringify(got) === JSON.stringify(want));

const card = (id, over = {}) => ({ id, kind: "card", lang: "en", q: `Card ${id}`, name: `Card ${id}`, number: String(id).padStart(3, "0"), set: "Chaos Rising", setSlug: "chaos-rising", image: "https://assets.tcgdex.net/en/me/me04/001/low.webp", lowPence: 900, pence: 1000 + id, month: 0.1, ...over });
const known = new Map([1, 2, 3, 4].map((n) => [n, card(n)]));
known.set(9, card(9, { kind: "sealed", number: null, name: "Elite Trainer Box" }));

/* -- what comes off the wire --------------------------------------------- */
{
  const p = cleanPost({ title: "  Gengar\n\u202e top ", items: [{ id: 1, name: "Mine", pence: 5, image: "https://evil.example/x.png", typed: 99 }, { id: 1 }, { id: 777 }, { id: "2" }], basis: "guide", secret: "x", code: "../etc" }, known);
  eq("the title is one clean line", p.title, "Gengar top");
  eq("a card is on it once, and an unknown id isn't on it", p.items.map((x) => x.id), [1, 2]);
  eq("the price is ours, never the browser's", p.items[0].pence, 1001);
  eq("so is the picture", p.items[0].image, card(1).image);
  eq("a name can be edited", p.items[0].name, "Mine");
  ok("nothing extra is kept", !("secret" in p));
  eq("a bad address is refused", p.code, null);
  const many = new Map(Array.from({ length: 90 }, (_, i) => [i + 1, card(i + 1)]));
  eq("capped", cleanPost({ items: [...many.keys()].map((id) => ({ id })) }, many).items.length, MAX_ITEMS);
  eq("rubbish is an empty post, not an error", cleanPost(null, known).items, []);
}

/* -- one kind of price per post ------------------------------------------ */
{
  const raw = { title: "T", items: [{ id: 1, sold: 500, sales: 2 }, { id: 2 }], basis: "sold" };
  const p = cleanPost(raw, known);
  eq("a card with no UK price has none, and never borrows the guide's", p.items.map((x) => x.pence), [500, null]);
  ok("which stops it going out, naming the card", problems(p).stop.some((t) => t.includes("Card 2")));
  ok("two sales is said out loud", problems(p).look.some((t) => /three sales/.test(t)));
  ok("typed prices need a source", problems(cleanPost({ title: "T", basis: "typed", items: [{ id: 1, typed: 100 }] }, known)).stop.some((t) => /came from/.test(t)));
  for (const b of Object.keys(BASES)) if (b !== "typed") ok(`${b} says where its prices come from`, basisLine({ ...p, basis: b }).length > 10);
  ok("no title stops it", problems({ ...p, title: "" }).stop.length > 0);
  ok("an average with nobody selling is pointed out", problems(cleanPost({ title: "T", items: [{ id: 7 }] }, new Map([[7, card(7, { lowPence: null })]]))).look.some((t) => /old sales/.test(t)));
  const twins = cleanPost({ title: "T", items: [{ id: 1 }, { id: 5 }] }, new Map([...known, [5, card(5, { number: "001" })]]));
  ok("two printings at one number are pointed out", problems(twins).look.some((t) => /2 times/.test(t)));
  const blank = cleanPost({ title: "T", items: [{ id: 6 }] }, new Map([[6, card(6, { image: null })]]));
  ok("a card with no picture is named", problems(blank).look.some((t) => t.includes("Card 6")));
}

{
  const posts = read("apps/public/app/api/studio/posts/route.js"), pic = read("apps/public/app/p/[code]/[shape]/[page]/route.js"), maker = read("apps/public/app/studio/Maker.js");
  eq("a looked-up price keeps the day it was looked up", cleanPost({ basis: "sold", items: [{ id: 1, sold: 5, at: "2026-11-01" }] }, known).items[0].at, "2026-11-01");
  ok("and the post is dated by its oldest", /post\.items\.map\(\(x\) => \(x\.at/.test(read("apps/public/lib/studio/resolve.js")));
  ok("something that lost its price blocks the save", /if \(lost\) return bad/.test(posts) && problems({ ...cleanPost({ title: "T", items: [{ id: 1 }] }, known), items: [{ ...card(1), gone: true }] }).stop.length === 1);
  ok("UK sold is the UK figure, not the pooled one", /sold: r\.marketPence/.test(maker) && !/r\.pence/.test(maker));
  ok("a made-up query is redirected, never drawn", /nextUrl\.search !== v/.test(pic) && /nextUrl\.search\)/.test(read("apps/public/app/post/[date]/[kind]/[shape]/route.js")));
  ok("a post waiting for its time isn't on /links", /feedAt/.test(read("apps/public/app/links/page.js")));
  for (const m of ["052_market", "053_post_items"]) ok(`${m} lets the server write`, /to service_role;/.test(read(`supabase/migrations/${m}.sql`)));
}

/* -- laying it out ------------------------------------------------------- */
for (const [shape, [w, h]] of Object.entries(SHAPES)) for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) {
  const b = layout(n, w - 92, h * 0.68, { words: 70 });
  ok(`${n} on ${shape} all have a place`, b.cols * b.rows >= n && b.w > 40);
  ok(`${n} on ${shape} fit across`, b.cols * b.w <= w - 92);
  ok(`${n} on ${shape} fit down (${b.cols}x${b.rows}, ${b.h})`, b.rows * (b.h + 70) <= h * 0.68 + 1);
}
eq("fifteen on a feed post is five by three", layout(15, 988, 900).cols, 5);
{
  const post = { items: Array.from({ length: 32 }, (_, i) => card(i + 1)), per: 15 };
  eq("carousel pages", pagesOf(post).map((p) => p.length), [15, 15, 2]);
  eq("one set: the number tells them apart", underLine(card(1), { items: [card(1), card(2)], under: "auto" }), "001");
  eq("several sets: the set does", underLine(card(1), { items: [card(1), card(2, { set: "Fossil" })], under: "auto" }), "Chaos Rising");
}

{
  const box = (name, set, sealedType = "elite-trainer-box") => ({ kind: "sealed", name, set, sealedType });
  const etbs = [box("Furious Fists Elite Trainer Box", "Furious Fists"), box("XY Elite Trainer Box", "XY"), box("BREAKthrough Elite Trainer Box (Mega Mewtwo X)", "BREAKthrough")];
  eq("a wall of ETBs doesn't say ETB fifteen times", etbs.map((x) => pictureName(x, { items: etbs })), ["Furious Fists", "XY", "BREAKthrough (Mega Mewtwo X)"]);
  const one = [box("Chaos Rising Booster Box", "Chaos Rising", "booster-box"), box("Chaos Rising Tin", "Chaos Rising", "tin")];
  eq("nor does one set repeat its name", one.map((x) => pictureName(x, { items: one })), ["Booster Box", "Tin"]);
  eq("a card's name is left alone", pictureName(card(1), { items: [card(1)] }), "Card 1");
}

/* -- the words, and the way back to the site ------------------------------ */
{
  const p = cleanPost({ title: "Every Gengar that matters", subtitle: "The 4 dearest", items: [1, 2, 3, 4].map((id) => ({ id })), code: "gengar" }, known);
  p.asOf = "2026-12-27";
  const c = captions(p);
  eq("the address is short enough to type", linkFor(p), "lastcomp.co.uk/p/gengar");
  for (const k of ["instagram", "reply"]) ok(`${k} carries the address`, c[k].includes("lastcomp.co.uk/p/gengar"));
  ok("every caption is dated", ["instagram", "x", "alt"].every((k) => c[k].includes("27 Dec 2026")));
  ok("X fits", [...c.x].length <= 280);
  ok("no caption has an eBay link", !/ebay\.co|rover|mkcid|campid/i.test(Object.values(c).join(" ")));
  ok("only daily prices are called today's", /today's/.test(c.instagram + c.reply) && !/today's/.test(Object.values(captions({ ...p, basis: "typed", source: "Auctions" })).join(" ")));
  const sixty = { ...p, items: Array.from({ length: 60 }, (_, i) => card(i + 1, { name: `A rather long card name ${i}` })) };
  ok("sixty cards still fit Instagram's 2,200", captions(sixty).instagram.length <= 2200);
  ok("and X's 280", [...captions(sixty).x].length <= 280);
}
eq("address from a title", codeFrom("Every Gengar that matters!"), "every-gengar-that-matters");
for (const [v, want] of [["gengar", true], ["gengar-2", true], ["a", false], ["Gengar", false], ["-x", false], ["a--b", false], ["../x", false], ["x".repeat(33), false], [null, false]]) eq(`isCode(${v})`, isCode(v), want);

/* -- pictures only from where our table points ---------------------------- */
eq("tcgdex becomes a JPEG Satori can draw", artUrl("https://assets.tcgdex.net/en/swsh/swsh7/215/low.webp", 160), "https://assets.tcgdex.net/en/swsh/swsh7/215/low.jpg");
eq("and a big one when it's big", artUrl("https://assets.tcgdex.net/en/swsh/swsh7/215/low.webp", 500), "https://assets.tcgdex.net/en/swsh/swsh7/215/high.jpg");
for (const bad of ["http://assets.tcgdex.net/a/low.webp", "https://169.254.169.254/latest", "https://assets.tcgdex.net.evil.example/a", "file:///etc/passwd", null, 4]) eq(`never fetched: ${bad}`, artUrl(bad, 100), null);

/* -- ideas ---------------------------------------------------------------- */
{
  const facets = { sets: Array.from({ length: 12 }, (_, i) => ({ slug: `s${i}`, name: `Set ${i}`, kind: "card", lang: i % 4 ? "en" : "ja", lane: i % 3 ? "modern" : "vintage", released: `20${10 + i}-01-01`, count: 40 })), artists: [{ slug: "a", name: "A", count: 20 }], rarities: [] };
  const a = ideasFor("2026-12-27", facets), b = ideasFor("2026-12-28", facets);
  ok("a full page of ideas", a.length >= 9);
  ok("no two the same", new Set(a.map((x) => x.key)).size === a.length);
  ok("tomorrow's differ", a.map((x) => x.key).join() !== b.map((x) => x.key).join());
  ok("sealed and Japanese are both in there", a.some((x) => x.filter.kind === "sealed") && a.some((x) => x.filter.lang === "ja"));
  ok("an empty database gives no set or artist ideas", ideasFor("2026-12-27", null).every((x) => !x.filter.set && !x.filter.artist));
  eq("words for a filter", wordsFor({ kind: "card", lang: "ja", name: "Gengar", sort: "value" }, facets, 8), { title: "Gengar", subtitle: "The 8 dearest Japanese cards" });
}

/* -- where a tap goes ----------------------------------------------------- */
eq("an English card has a UK price page", itemPath(card(1)), "/card/Card%201");
ok("sealed goes to its own page", itemPath(card(9, { kind: "sealed", q: null })).startsWith("/item/9-"));
eq("eBay reads brackets as a list, so they go", itemSearch({ kind: "sealed", lang: "en", name: "Call of Legends Booster Box (18 Boosters)" }), "Pokemon Call of Legends Booster Box");
ok("a Japanese card is searched for as one", itemSearch(card(1, { lang: "ja" })).includes("Japanese"));

/* -- the password, and what's behind it ----------------------------------- */
{
  process.env.STUDIO_PASSWORD = "";
  // gate.js imports next/headers, which only exists inside Next, so its signing is read here rather than run.
  const gate = read("apps/public/lib/studio/gate.js");
  ok("no password set means nobody, not everybody", /length >= 8/.test(gate) && /if \(!studioReady\(\)\) return false/.test(gate) && /studioReady\(\) && same/.test(gate));
  ok("compared in constant time", /timingSafeEqual/.test(gate));
  ok("passes run out", /> now \/ 1000/.test(gate));
  const walk = (d) => readdirSync(join(ROOT, d)).flatMap((n) => { const p = join(d, n); return statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p]; });
  for (const f of walk("apps/public/app/api/studio")) {
    if (f.includes("/login/")) continue;
    const src = read(f);
    const handlers = src.match(/export async function (GET|POST|DELETE|PATCH|PUT)/g) || [];
    eq(`${f}: every way in asks first`, (src.match(/const no = await studioRefusal\(\);\s*if \(no\) return no;/g) || []).length, handlers.length);
  }
  ok("guesses are limited, and an uncountable guess is refused", /count == null\) return/.test(read("apps/public/app/api/studio/login/route.js")));
  ok("the Studio page asks too", /!\(await signedIn\(\)\)/.test(read("apps/public/app/studio/page.js")));
  const store = "apps/public/lib/studio/store.js";
  const named = [...walk("apps/public/app"), ...walk("apps/public/lib")].filter((f) => f.endsWith(".js") && /from\(["']studio_posts/.test(read(f)));
  eq("one file names the table", named, [store]);
}

/* -- the page a post leads to --------------------------------------------- */
{
  const page = read("apps/public/app/p/[code]/page.js"), draw = read("apps/public/app/p/draw.js");
  ok("it says the eBay links are affiliate links, above the list", page.indexOf("affiliate link") > 0 && page.indexOf("affiliate link") < page.indexOf("post.items.map((it"));
  ok("and tags them with the post", /cardCustomId\("post-card", \{ set: post\.code/.test(page));
  ok("noindex, with no canonical", /index: false/.test(page) && !/canonical/.test(page));
  ok("reads nothing that costs a request", !/api\/price|soldcomps/i.test(page + draw));
  ok("the picture is dated and says where prices came from", /longDate\(post\.asOf\)/.test(draw) && /basisLine\(post\)/.test(draw));
  ok("and is buffered, so a drawing error can be caught", /arrayBuffer\(\)/.test(draw));
  ok("one renderer", (draw.match(/new ImageResponse/g) || []).length === 1);
  ok("the picture carries no eBay link", !/ebay\.co/i.test(draw));
  const studio = readdirSync(join(ROOT, "apps/public/app/studio")).map((f) => read(`apps/public/app/studio/${f}`)).join("\n");
  ok("no affiliate link in the Studio: they'd be ours to click", !/epnLink|ebaySearchUrl/.test(studio));
  ok("the tray never shows to a visitor", /if \(!on \|\| !ids\.length/.test(read("apps/public/app/PostTray.js")) && /if \(!on \|\| !id\)/.test(read("apps/public/app/PostTray.js")));
}

console.log(failures ? `\nstudio: ${failures} of ${ran} failed` : `studio: ${ran} checks passed`);
process.exit(failures ? 1 : 0);
