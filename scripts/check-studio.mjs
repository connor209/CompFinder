/**
 * The Studio: what a post may hold, who may make one, and where it leads.
 *
 *   node scripts/check-studio.mjs      (or: npm run check)
 */
import { evidenceCsv, evidenceFor, pricesFrom } from "../apps/public/lib/studio/evidence.js";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BASES, FORMATS, MAX_ITEMS, SHAPES, basisLine, captions, cleanPost, codeFor, codeFrom, factsOf, formatOf, isCode, layout, linkFor, numbered, pagesOf, pictureName, priceText, sideTrim, problems, swingLine, swingPct, totalOf, underLine } from "../apps/public/lib/studio/post.js";
import { swingOf } from "../apps/public/lib/studio/swings.js";
import { fillBudget, ideasFor, mixed, wordsFor, wordsForFormat } from "../apps/public/lib/studio/ideas.js";
import { artUrl } from "../apps/public/lib/studio/art.js";
import { HOSTS, pictureFrom, pictureOnPage } from "../apps/public/lib/studio/pictures.js";
import { CLEAR, PLACE, VIDEO, VIDEO_MAX, endLine, sceneAt, videoPlan } from "../apps/public/lib/studio/video-plan.js";
import { lotOf, lotParts, lotText, worthText } from "../apps/public/lib/studio/worth.js";
import { VERSIONS, isVersion, searchOf } from "../apps/public/lib/studio/versions.js";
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
  ok("UK sold is the UK figure, not the pooled one", /pricesFrom\(x, res\.comps/.test(read("apps/public/app/studio/Maker.js")) && /sold: r\.marketPence/.test(read("apps/public/lib/studio/evidence.js")));
  ok("a made-up query is redirected, never drawn", /nextUrl\.search !== v/.test(pic) && /nextUrl\.search\)/.test(read("apps/public/app/post/[date]/[kind]/[shape]/route.js")));
  ok("a post waiting for its time isn't on /links", /feedAt/.test(read("apps/public/app/links/page.js")));
  for (const m of ["052_market", "053_post_items"]) ok(`${m} lets the server write`, /to service_role;/.test(read(`supabase/migrations/${m}.sql`)));
}

/* -- laying it out ------------------------------------------------------- */
for (const [shape, [w, h]] of Object.entries(SHAPES)) for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) {
  const across = w - 92 - sideTrim([w, h]) * 2, b = layout(n, across, h * 0.68, { words: 70 });
  ok(`${n} on ${shape} all have a place`, b.cols * b.rows >= n && b.w > 40);
  ok(`${n} on ${shape} fit across`, b.cols * b.w <= across);
  ok(`${n} on ${shape} fit down (${b.cols}x${b.rows}, ${b.h})`, b.rows * (b.h + 70) <= h * 0.68 + 1);
}
eq("Instagram's 3:4 frame takes 34px off each side of a feed post, and nothing off the rest", Object.values(SHAPES).map(sideTrim), [34, 0, 0, 0]);
for (const f of ["apps/public/app/p/draw.js", "apps/public/app/post/[date]/[kind]/[shape]/route.js"]) ok(`${f} keeps clear of what Instagram trims`, /const side = .*sideTrim\(/.test(read(f)));
eq("fifteen on a feed post is five by three", layout(15, 920, 900).cols, 5);
{
  const post = { items: Array.from({ length: 32 }, (_, i) => card(i + 1)), per: 15 };
  eq("carousel pages", pagesOf(post).map((p) => p.items.length), [15, 15, 2]);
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

/* -- pictures added by hand ------------------------------------------------ */
{
  const L = "https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com", T = "https://tcgplayer-cdn.tcgplayer.com/product/613669_400w.jpg", P = "https://www.pokemon-card.com/assets/images/card_images/large/M7/050856_P_MADATSUBOMI.jpg";
  for (const [typed, want] of [
    ["https://www.tcgplayer.com/product/613669/pokemon-japan-web-gengar?Language=Japanese&page=1", T], ["tcgplayer.com/product/613669", T],
    ["https://tcgplayer-cdn.tcgplayer.com/product/613669_in_1000x1000.jpg", T],
    ["https://limitlesstcg.com/cards/jp/SVP/52", `${L}/tpc/SVP/SVP_52_R_JP_LG.png`], ["https://limitlesstcg.com/cards/SVI/1", `${L}/tpci/SVI/SVI_001_R_EN_LG.png`],
    ["https://limitlesstcg.com/cards/en/MEP/28?translate=en", `${L}/tpci/MEP/MEP_028_R_EN_LG.png`], [`${L}/tpc/SVP/SVP_52_R_JP_SM.png`, `${L}/tpc/SVP/SVP_52_R_JP_LG.png`], [`${L}/tpc/SVP/SVP_52_R_JP.png`, `${L}/tpc/SVP/SVP_52_R_JP_LG.png`],
    [`http://${P.slice(8)}?v=2`, P], [P.replace("www.", ""), P], ["https://assets.tcgdex.net/en/swsh/swsh7/215/low.webp", "https://assets.tcgdex.net/en/swsh/swsh7/215/low.webp"]
  ]) eq(`pasted: ${typed}`, pictureFrom(typed).url, want);
  eq("a card on the Japanese site is read off its page", pictureFrom("https://www.pokemon-card.com/card-search/details.php/card/50856/regu/all").page, "https://www.pokemon-card.com/card-search/details.php/card/50856/");
  eq("the picture on that page", pictureOnPage('<img class="fit" src="/assets/images/card_images/large/M7/050856_P_MADATSUBOMI.jpg">'), P);
  eq("a page with none", pictureOnPage("<p>nothing</p>"), null);
  for (const bad of ["", "gengar", "https://i.ebayimg.com/images/g/a/s-l1600.jpg", "https://www.tcgplayer.com/search/pokemon/product?q=mew", "https://limitlesstcg.com/cards", "https://169.254.169.254/product/1_200w.jpg", "https://tcgplayer-cdn.tcgplayer.com.evil.example/product/1_a.jpg", "https://user@www.pokemon-card.com/assets/images/card_images/a.jpg", "https://www.pokemon-card.com/assets/images/card_images/../../x.jpg", "https://www.pokemon-card.com/", "javascript:alert(1)", `${L}/other/x.png`, "https://__proto__/a.png"])
    ok(`refused, with a reason: ${bad}`, !!pictureFrom(bad).error && !pictureFrom(bad).url);
  for (const [typed] of [["https://limitlesstcg.com/cards/jp/SVP/52"], [P], [T]]) ok("what we accept can be drawn", !!artUrl(pictureFrom(typed).url, 600));
  const privacy = read("apps/public/app/privacy/page.js");
  eq("the privacy page names every site a picture comes from", Object.keys(HOSTS).length, ["TCGdex", "TCGplayer", "pokemontcg.io", "Limitless", "card site"].filter((n) => privacy.includes(n)).length);
  const build = read("scripts/build-post-items.mjs"), store = read("apps/public/lib/studio/pictures-store.js"), screen = read("apps/public/app/studio/Pictures.js");
  ok("the morning job puts a hand-picked one first, cards and sealed", /return hand\.get\(id\) \|\|/.test(build) && /image: hand\.get\(p\.idProduct\) \|\|/.test(build));
  ok("and stops rather than forget them", /if \(!err\.missing\) throw err;/.test(build.slice(build.indexOf("const hand ="), build.indexOf("const pictures ="))));
  ok("nothing is saved that didn't load as a picture", store.indexOf("await lookAt(text)") < store.indexOf('upsert({ id, image'));
  ok("nor without being seen beside the name first", /link: seen/.test(screen) && /seen && \(/.test(screen));
}

/* -- ideas ---------------------------------------------------------------- */
{
  const facets = { sets: Array.from({ length: 12 }, (_, i) => ({ slug: `s${i}`, name: `Set ${i}`, kind: "card", lang: i % 4 ? "en" : "ja", lane: i % 3 ? "modern" : "vintage", released: `20${10 + i}-01-01`, count: 40 })), artists: [{ slug: "a", name: "A", count: 20 }], rarities: [] };
  const a = ideasFor("2026-12-27", facets), b = ideasFor("2026-12-28", facets);
  ok("a full page of ideas", a.length >= 9);
  ok("no two the same", new Set(a.map((x) => x.key)).size === a.length);
  ok("tomorrow's differ", a.map((x) => x.key).join() !== b.map((x) => x.key).join());
  ok("sealed and Japanese are both in there", a.some((x) => x.filter.kind === "sealed") && a.some((x) => x.filter.lang === "ja"));
  ok("an empty database gives no set or artist ideas", ideasFor("2026-12-27", null).every((x) => !x.filter.set && !x.filter.artist));
  eq("words for a filter", wordsFor({ kind: "card", lang: "ja", name: "Gengar", sort: "value" }, facets, 8), { title: "Gengar", subtitle: "The 8 most expensive Japanese cards" });
  eq("words for the eBay ranking name eBay", wordsFor({ kind: "card", lang: "en", name: "Gengar", sort: "ebay" }, facets, 8), { title: "Gengar", subtitle: "The 8 most expensive cards on eBay UK" });
}

/* -- where a tap goes ----------------------------------------------------- */
eq("an English card has a UK price page", itemPath(card(1)), "/card/Card%201");
ok("sealed goes to its own page", itemPath(card(9, { kind: "sealed", q: null })).startsWith("/item/9-"));
eq("eBay reads brackets as a list, so they go", itemSearch({ kind: "sealed", lang: "en", name: "Call of Legends Booster Box (18 Boosters)" }), "Pokemon Call of Legends Booster Box");
ok("a Japanese card is searched for as one", itemSearch(card(1, { lang: "ja" })).includes("Japanese"));

/* -- the kinds of post ---------------------------------------------------- */
{
  const make = (raw, map = known) => { const p = cleanPost({ title: "T", ...raw }, map); p.asOf = "2026-12-27"; return p; };
  const ids = (...n) => n.map((id) => ({ id }));
  eq("a post saved before there were kinds is a list", [formatOf({}), formatOf(make({}))], ["grid", "grid"]);
  eq("a made-up kind is a list", make({ format: "constructor" }).format, "grid");
  eq("a list keeps no budget or facts", Object.keys(make({ items: ids(1), budget: 5 })).includes("budget") || "artist" in make({ items: ids(1) }).items[0], false);
  ok("one card for a spotlight", problems(make({ format: "spotlight", items: ids(1, 2) })).stop.length === 1 && !problems(make({ format: "spotlight", items: ids(1) })).stop.length);
  ok("two for this or that", problems(make({ format: "versus", items: ids(1) })).stop.length === 1 && problems(make({ format: "versus", items: ids(1, 2, 3) })).stop.length === 1 && !problems(make({ format: "versus", items: ids(1, 2) })).stop.length);
  eq("neither is split over pictures", [pagesOf(make({ format: "versus", per: 1, items: ids(1, 2) })).length, pagesOf(make({ format: "spotlight", items: ids(1, 2) }))[0].items.length], [1, 1]);

  const one = make({ format: "spotlight", items: ids(1) }, new Map([[1, card(1, { artist: "A", released: "2026-05-01" })]]));
  ok("a spotlight has the card's facts", factsOf(one.items[0], one).some(([k]) => k === "Artist") && factsOf(one.items[0], one).some(([k]) => k === "Last 30 days"));
  ok("and Cardmarket's move never sits by an eBay price", !factsOf(one.items[0], { ...one, basis: "sold" }).some(([k]) => k === "Last 30 days"));

  const guess = make({ title: "Guess the price", format: "guess", per: 4, items: ids(1, 2, 3, 4, 9), code: "guess" });
  eq("prices hidden, then shown", pagesOf(guess).map((p) => [p.items.length, p.hide]), [[4, true], [4, false], [1, true], [1, false]]);
  const g = captions(guess);
  ok("no caption gives the answers away", ["instagram", "x", "alt", "reply"].every((k) => !/£\d/.test(g[k])));
  ok("but the second picture's description has them", /£10\.01/.test(g.answers));
  ok("and it owns up that the page shows the prices", /prices are all showing/.test(g.instagram));
  ok("a scheduler would lose the answers, so it's said", problems({ ...guess, feedAt: "2026-12-28T09:00:00.000Z" }).look.some((t) => /without its answers/.test(t)));
  const dear = [5, 4, 3, 2, 1].map((n) => card(n));
  ok("dearest first is mixed up, losing nothing", mixed(dear).map((x) => x.id).join() !== "5,4,3,2,1" && mixed(dear).length === 5 && mixed(mixed(dear)).length === 5);
  ok("two always swap or mix", mixed([card(1), card(2)]).map((x) => x.id).join() !== "1,2");

  const buys = make({ title: "What £50 buys", format: "budget", budget: 5000, items: ids(1, 2, 3, 4) });
  eq("the total is the sum, to the penny", [totalOf(buys), captions(buys).x.includes("All 4 come to £40.10.")], [4010, true]);
  eq("prices on it always show their pence, so they add up", [priceText(12345, buys), priceText(12345, guess)], ["£123.45", "£123"]);
  ok("inside the budget goes out", !problems(buys).stop.length);
  ok("over it doesn't, and says by how much", problems({ ...buys, budget: 4000 }).stop.some((t) => t.includes("£0.10 over £40")));
  ok("no budget doesn't", problems({ ...buys, budget: null }).stop.length > 0);
  ok("a title naming another figure is pointed out", problems({ ...buys, title: "What £60 buys" }).look.some((t) => /title says £60/.test(t)));
  ok("only a list and a guess are numbered", numbered(guess) && !numbered(buys));

  const shop = Array.from({ length: 300 }, (_, i) => card(i + 1, { pence: (i + 1) * 40 }));
  const ask = async (f) => ({ rows: shop.filter((x) => x.pence <= Math.round(f.max * 100)).sort((a, b) => b.pence - a.pence).slice(0, f.size) });
  for (const n of [2, 6, 15]) { const got = await fillBudget(ask, {}, 5000, n); const sum = totalOf({ items: got }); ok(`£50 over ${n} fits and is mostly spent (${sum})`, got.length === n && sum <= 5000 && sum > 4500 && new Set(got.map((x) => x.id)).size === n); }
  ok("a cap on each is kept to", (await fillBudget(ask, { max: "4" }, 5000, 6)).every((x) => x.pence <= 400));
  eq("a search that fails isn't an empty answer", await fillBudget(async () => null, {}, 5000, 3), null);

  eq("addresses short enough to print", [codeFor({ format: "versus", title: "Which would you rather have?", items: [{ name: "Gengar" }, { name: "Gengar VMAX" }] }), codeFor({ format: "guess", title: "Guess the price", subtitle: "Charizard", items: [] })], ["gengar-or-gengar-vmax", "guess-charizard"]);
  for (const [k, f] of Object.entries(FORMATS)) {
    const p = make({ format: k, budget: 5000, items: ids(1, 2, 3, 4).slice(0, f.max).map((x) => ({ ...x, ...(k === "worth" ? { sold: 500 } : {}) })), code: "x-y" }), c = captions(p), w = wordsForFormat(k, { title: "Gengar", subtitle: "The 4" }, p);
    ok(`${k}: dated, sourced, addressed, no eBay link`, ["instagram", "x", "alt"].every((n) => c[n].includes("27 Dec 2026") && c[n].includes(basisLine(p))) && c.instagram.includes("lastcomp.co.uk/p/x-y") && [...c.x].length <= 280 && !/ebay\.co/i.test(Object.values(c).join()));
    ok(`${k}: no em dashes`, !/\u2014/.test([f.label, f.hint, w.title, w.subtitle, endLine(p), ...Object.values(c)].join()));
  }
}

/* -- what's it worth ------------------------------------------------------- */
{
  const make = (items, more = {}, map = known) => ({ ...cleanPost({ format: "worth", basis: "guide", title: "What’s it worth?", per: 1, items, ...more }, map), asOf: "2026-12-27" });
  const p = make([{ id: 1, sold: 500, show: "one" }, { id: 2, sold: 2000, saleLow: 1420, saleHigh: 2670, version: "prerelease" }, { id: 3, sold: 300, saleLow: 200, saleHigh: 400, qty: 3 }], { code: "worth-it" });
  eq("always eBay UK sold prices", p.basis, "sold");
  eq("a range, or one price, card by card", p.items.map(worthText), ["£5.00", "£14-£27", "£2.00-£4.00"]);
  eq("the total takes both, and every copy", [lotOf(p), lotText(p)], [{ low: 2520, high: 4370, cards: 5 }, "£25 to £44"]);
  eq("one picture, the most valuable first", pagesOf(p).map((x) => x.items.map((y) => y.id)), [[2]]);
  eq("which says what it leaves off", lotParts(p, 2), ["With 3 more on the full list"]);
  eq("the version is under the name", underLine(p.items[1], p), "Prerelease, Chaos Rising");
  const c = captions(p);
  ok("the reply has the total, the version, how many, and the link", c.comment.includes("£25 to £44") && c.comment.includes("(Prerelease): £14-£27") && c.comment.includes("3 x Card 3") && c.comment.includes("£2.00-£4.00 each") && c.comment.includes("https://lastcomp.co.uk/p/worth-it"));
  ok("and there's one for groups that take links down", !/lastcomp|https?:/.test(c.plain));
  ok("a lot sold in one go brings less, and it says so", /usually brings less/.test(c.comment));
  ok("we say we buy, unless told not to", /We buy cards too, so check the prices yourself/.test(c.comment) && !/We buy/.test(captions(make([{ id: 1, sold: 500 }], { buying: false })).comment));
  ok("but never on the picture", !/WE_BUY|[Ww]e buy/.test(read("apps/public/app/p/draw.js")));

  const own = make([{ id: 1, sold: 500, show: "one", mine: 900 }, { id: 2, myLow: 1800, myHigh: 3000 }]);
  eq("our own figure is starred", own.items.map(worthText), ["£9.00*", "£18-£30*"]);
  ok("and the star is explained wherever it's shown", basisLine(own).endsWith("* our own estimate") && captions(own).comment.includes("A * is our own estimate") && !basisLine(p).includes("*"));
  ok("no price stops it, and Cardmarket's is never borrowed", /No eBay UK sold price for Card 1\. Type your own/.test(problems(make([{ id: 1 }])).stop.join()));
  ok("a range the wrong way round stops it", /starts higher than it ends/.test(problems(make([{ id: 1, myLow: 900, myHigh: 400 }])).stop.join()));
  eq("too few sales for a range shows the one price", worthText(make([{ id: 1, sold: 700 }]).items[0]), "£7.00");
  eq("the bulk is counted only when it's priced", [lotOf(make([{ id: 1, sold: 500 }], { rest: 300 })).high, lotOf(make([{ id: 1, sold: 500 }], { rest: 300, restPence: 1000 })).high], [500, 1500]);
  eq("and it always says which", [lotParts(make([{ id: 1, sold: 500 }], { rest: 300 })), lotParts(make([{ id: 1, sold: 500 }], { rest: 300, restPence: 1000 }))], [["Not counting about 300 other cards"], ["With about 300 other cards"]]);
  eq("rubbish off the wire is nothing", [make([{ id: 1, sold: "5", qty: -2, version: "constructor", mine: 1.5 }]).items[0]].map((x) => [x.pence, x.qty, x.version])[0], [null, 1, "plain"]);
  ok("a saved one opens as it was", JSON.stringify(cleanPost(p, known).items) === JSON.stringify(p.items));
  ok("it's for the person asking: off our links page and the feed", !p.feedAt && make([{ id: 1, sold: 500 }], { feedAt: "2026-12-28T09:00:00Z" }).feedAt === null && /formatOf\(p\) !== "worth"/.test(read("apps/public/app/links/page.js")));
  eq("the address is named after the best card", codeFor({ format: "worth", title: "What’s it worth?", items: [{ name: "Popplio", pence: 1 }, { name: "Misty's Seadra", pence: 9 }] }), "worth-mistys-seadra");

  eq("an ordinary copy is the card page's own search", searchOf({ q: "Gastly 1 X" }), "Gastly 1 X");
  eq("another copy asks for itself", searchOf({ q: "Gastly 1 X", version: "first" }), "Gastly 1 X 1st edition");
  ok("1st class post is not a 1st Edition", !isVersion({ version: "first" }, "Gastly 1/2 free 1st class post") && isVersion({ version: "first" }, "Gastly 1/2 1st Edition") && isVersion({ version: "first" }, "Gastly 1/2 First Ed"));
  ok("a title with both patterns is neither", ["pokeball", "masterball"].every((version) => !isVersion({ version }, "Pikachu poke ball master ball holo")) && isVersion({ version: "pokeball" }, "Pikachu Poké Ball") && isVersion({ version: "masterball" }, "Pikachu Masterball"));
  ok("every version has a name and a search", Object.entries(VERSIONS).every(([k, v]) => v.label && (k === "plain") === !v.words));
  let n = 0;
  const sale = (pounds, extra = "") => ({ title: `Misty's Seadra 9/132 Gym Heroes Holo ${extra}`, itemPricePence: pounds * 100, postagePence: 0, condition: "", itemLocation: null, _source: { itemId: `22345${++n}`, endedAt: `2026-12-${10 + n}T10:00:00Z` } });
  const all = [18, 19, 20, 21, 22, 26].map((v) => sale(v)).concat([30, 31, 32, 33, 34].map((v) => sale(v, "Prerelease"))), x = { id: 5, name: "Misty's Seadra", number: "9", set: "Gym Heroes", q: "Misty's Seadra 9 Gym Heroes" };
  const pre = evidenceFor({ ...x, version: "prerelease" }, all, "sold"), first = evidenceFor({ ...x, version: "first" }, all, "sold");
  ok("a stamped copy is priced off stamped sales alone", pre.used.length === 5 && pre.used.every((s) => /Prerelease/.test(s.title)) && pre.pence > 3000 && pre.saleLow >= 3000);
  ok("a version nobody sold has no price, and the sales say why", first.pence === null && first.left.length === all.length && first.left.every((s) => s.why === "Doesn’t say 1st Edition"));
}

/* -- then and now --------------------------------------------------------- */
{
  const day = (i, avg7, trend = avg7) => ({ as_of: `2026-11-${String(i).padStart(2, "0")}`, avg7, trend });
  const rows = Array.from({ length: 20 }, (_, i) => day(i + 1, 100 - i));
  const sw = swingOf([...rows, day(25, 400, 90)], 0.8);
  eq("the high and the low, dated, in pounds", sw, { high: { pence: 8000, at: "2026-11-01" }, low: { pence: 6480, at: "2026-11-20" } });
  eq("a fortnight at least", swingOf(rows.slice(0, 10), 0.8), null);
  const ids = (...n) => n.map((id) => ({ id }));
  const known = new Map([1, 2, 3].map((i) => [i, { ...card(i), pence: 5000, swings: i === 3 ? null : { high: { pence: 8000, at: "2026-11-01" }, low: { pence: 5000, at: "2026-11-20" } } }]));
  const p = { ...cleanPost({ format: "swing", basis: "sold", title: "Falling", items: ids(1, 2) }, known), asOf: "2026-12-27" };
  eq("always the guide, so then and now are the same kind of price", [p.basis, p.items[0].then.pence, swingPct(p.items[0]), swingLine(p)], ["guide", 8000, -0.375, "Down as much as 37%"]);
  eq("a cover, one each, and the address", pagesOf(p).map((x) => x.kind), ["cover", "one", "one", "end"]);
  eq("nothing stops it", problems(p).stop, []);
  ok("both prices in the words", captions(p).instagram.includes("£80.00 on 1 Nov 2026, now £50.00 (−37%)"));
  ok("no history is said, not drawn", /Not enough price history/.test(problems(cleanPost({ format: "swing", title: "x", items: ids(3) }, known)).stop.join()));
  ok("nor is a card at its low said to have climbed", /within 5% of the lowest/.test(problems(cleanPost({ format: "swing", from: "low", title: "x", items: ids(1) }, known)).stop.join()));
  ok("120 days is never all time", /can't say all time/.test(problems({ ...p, title: "All time lows" }).stop.join()));
}

/* -- the video ------------------------------------------------------------ */
{
  for (const format of Object.keys(FORMATS)) for (let n = 1; n <= Math.min(FORMATS[format].max, 32); n++) {
    const p = { format, basis: "guide", items: Array.from({ length: n }, (_, i) => card(i + 1)) }, plan = videoPlan(p);
    ok(`${format} of ${n} runs 8 to 15 seconds (${plan.secs})`, plan.secs >= VIDEO.least - 1e-6 && plan.secs <= VIDEO.most + 1e-6);
    ok(`${format} of ${n}: scenes follow on, ending on the address`, plan.scenes.every((s, i) => s.secs > 0.5 && (!i || Math.abs(s.at - plan.scenes[i - 1].at - plan.scenes[i - 1].secs) < 1e-9)) && plan.scenes.at(-1).kind === "end" && sceneAt(plan, plan.secs - 0.01).kind === "end");
    const order = plan.scenes.filter((s) => s.i != null).map((s) => s.i);
    ok(`${format} of ${n}: last to first`, order.every((x, i) => !i || x === order[i - 1] - 1) && (format === "versus" || order.at(-1) === 0));
    ok(`${format} of ${n}: what is left out is counted`, plan.shown + plan.cut === n);
  }
  ok("a budget is never cut short, or its total would be wrong", VIDEO_MAX.budget >= FORMATS.budget.max);
  const video = read("apps/public/lib/studio/video.js"), button = read("apps/public/app/studio/VideoMaker.js"), art = read("apps/public/app/api/studio/art/route.js");
  const walk = (d) => readdirSync(join(ROOT, d)).flatMap((n) => { const p = join(d, n); return n === "node_modules" || n === ".next" ? [] : statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p]; });
  const js = walk("apps/public").filter((f) => f.endsWith(".js"));
  eq("one file has the MP4 writer", js.filter((f) => /from ["']mediabunny/.test(read(f))), ["apps/public/lib/studio/video.js"]);
  eq("and only a press loads it", js.filter((f) => /studio\/video["'.]/.test(read(f))), ["apps/public/app/studio/VideoMaker.js"]);
  ok("by a dynamic import", /await import\("@\/lib\/studio\/video"\)/.test(button) && !/from "@\/lib\/studio\/video"/.test(button));
  ok("a browser that can't is told so", /typeof VideoEncoder === "undefined"/.test(button) && /canEncodeVideo\("avc"/.test(video));
  ok("every scene is dated and sourced", /longDate\(post\.asOf\)/.test(video) && /basisLine\(post\)/.test(video));
  ok("no other site's picture on the canvas", (video.match(/fetch\(/g) || []).length === 1 && /fetch\(`\/api\/studio\/art\?/.test(video));
  ok("clear of the 4:5 feed crop, the caption and the buttons", CLEAR.top >= (VIDEO.height - VIDEO.width * 5 / 4) / 2 && VIDEO.height - CLEAR.bottom >= 400 && VIDEO.width - CLEAR.right >= 140);
  ok("and the lowest line drawn is inside it", 1560 * PLACE.scale + PLACE.y <= CLEAR.bottom && /ctx\.transform\(PLACE\.scale, 0, 0, PLACE\.scale, PLACE\.x, PLACE\.y\)/.test(video) && /FLOOR = 1545;/.test(video));
  ok("a missing stand-in font can't stop it", /allSettled\(\[600, 900\]/.test(video));
  ok("the picture route takes a post, never an address to fetch", /readPost\(p\.get\("code"\)\)/.test(art) && /loadArt\(/.test(art) && !/fetch\(|get\("(url|src)"\)/.test(art));
}

/* -- the sales behind a price ---------------------------------------------- */
{
  const x = { id: 1, name: "Moonbreon!!", number: "215/203", set: "Evolving Skies", q: "Umbreon VMAX 215/203 Evolving Skies" };
  let n = 100;
  const sale = (days, pounds, o = {}) => ({ title: "Umbreon VMAX 215/203 Evolving Skies Pokemon Card", itemPricePence: pounds * 100, postagePence: 0, condition: "", itemLocation: null, ...o, _source: { itemId: `1234567${++n}`, endedAt: new Date(Date.UTC(2026, 11, 26) - days * 86400000).toISOString() } });
  const comps = [sale(0, 800), sale(30, 830, { postagePence: 500 }), sale(3, 810), sale(4, 790), sale(5, 805),
    sale(1, 990, { itemLocation: "from Japan" }), sale(2, 2500, { title: "Umbreon VMAX 215/203 Evolving Skies PSA 10" }), sale(2, 9, { title: "Umbreon VMAX 215/203 Evolving Skies PSA 10 proxy" }), sale(2, 5, { title: "Umbreon VMAX 215/203 proxy" }), sale(2, 60, { title: "Umbreon VMAX 95/203 Evolving Skies" })];
  const p = pricesFrom(x, comps), sold = evidenceFor(x, comps, "sold"), ten = evidenceFor(x, comps, "psa10");
  eq("the figure is the one the lookup gave", [sold.pence, sold.used.length, ten.pence, ten.used.length], [p.sold, p.sales, p.psa10, p.salesPsa10]);
  eq("renaming a card on the picture doesn't change its price", p, pricesFrom({ ...x, name: "Umbreon VMAX" }, comps));
  eq("every sale is on the list once", [sold.used.length + sold.left.length, ten.used.length + ten.left.length], [10, 10]);
  const by = sold.used.reduce((t, s) => [t[0] + s.share * s.pence, t[1] + s.share], [0, 0]);
  eq("and the sum can be done by hand", Math.round(by[0] / by[1]), sold.pence);
  eq("postage is in it, and a month-old sale counts half", [sold.used.at(-1).pence, sold.used.at(-1).post, Math.round(sold.used.at(-1).share * 100)], [83500, 500, 50]);
  ok("each one left out says why", sold.left.every((s) => s.why) && sold.left.some((s) => s.why === "Overseas seller") && sold.left.some((s) => /Graded/.test(s.why)));
  eq("a PSA 10 is counted on its own list, and a fake one isn't", [ten.used.map((s) => s.pence), ten.left.filter((s) => s.pence === 900).map((s) => s.why)], [[250000], ["Not a card: custom, proxy or sealed"]]);
  const csv = evidenceCsv([{ name: "Umbreon 215/203", posted: p.sold, at: "2026-12-26", evidence: { ...sold, used: [{ ...sold.used[0], title: "=HYPERLINK(1), \"x\"" }], left: [] } }, { name: "Gone 1/1", posted: 500, at: null, evidence: null }]);
  ok("the spreadsheet can't run a seller's title, and names a card with nothing kept", csv.includes(`"'=HYPERLINK(1), ""x"""`) && /Gone 1\/1,5\.00,.*No kept sales/.test(csv));
  const route = read("apps/public/app/api/studio/evidence/route.js");
  ok("looking at the sales never costs a lookup", !/fetch\(|soldcomps/i.test(route) && !/api\/price/.test(read("apps/public/app/studio/Evidence.js")));
}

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
  eq("and one names hand_pictures", [...walk("apps/public/app"), ...walk("apps/public/lib")].filter((f) => f.endsWith(".js") && /from\(["']hand_pictures/.test(read(f))), ["apps/public/lib/studio/pictures-store.js"]);
}

/* -- the page a post leads to --------------------------------------------- */
{
  const page = read("apps/public/app/p/[code]/page.js"), draw = read("apps/public/app/p/draw.js");
  ok("it says the eBay links are affiliate links, above the list", page.indexOf("<AdNote") > 0 && page.indexOf("<AdNote") < page.indexOf("{items.map((it"));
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

/* -- looking cards up ------------------------------------------------------ */
{
  const { lookAll, dearestFirst, byPrice } = await import("../apps/public/lib/studio/lookups.js");
  const list = [1, 2, 3, 4, 5].map((id) => ({ id })), wait = async () => {};
  const run = async (bad, tries = {}) => { const r = await lookAll(list, async (x) => { tries[x.id] = (tries[x.id] || 0) + 1; if (bad(x.id, tries[x.id])) throw new Error("no"); return { sold: x.id }; }, { wait }); return [r.got.map((g) => g.x.id), r.failed.map((x) => x.id), r.gaveUp]; };
  eq("one card that fails is passed over", await run((id) => id === 2), [[1, 3, 4, 5], [2], false]);
  eq("one that fails once is tried again", await run((id, n) => id === 2 && n === 1), [[1, 2, 3, 4, 5], [], false]);
  eq("three in a row stops", await run((id) => id > 1), [[1], [2, 3, 4], true]);
  eq("a stop is a stop", (await lookAll(list, async () => ({}), { wait, stopped: () => true })).got.length, 0);
  const pitch = [{ id: 1, pence: 900, sold: 11500 }, { id: 2, pence: 800, sold: 11900 }, { id: 3, pence: 700 }];
  ok("a list off the guide is dearest first", dearestFirst(pitch, "sold"));
  eq("and is put back in order on eBay's prices, the unpriced last", byPrice(pitch, "sold").map((x) => x.id), [2, 1, 3]);
  ok("still dearest first after a part of it is priced", dearestFirst(byPrice(pitch, "sold"), "sold"));
  ok("one put in order by hand is left alone", !dearestFirst([pitch[2], pitch[0], pitch[1]], "sold"));
}

console.log(failures ? `\nstudio: ${failures} of ${ran} failed` : `studio: ${ran} checks passed`);
process.exit(failures ? 1 : 0);
