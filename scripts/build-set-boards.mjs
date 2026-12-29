/**
 * The list of sets behind /sets and the sitemap: which have a ranking, and what
 * leads each, and every card one ranks, which is what gives it a page of its
 * own for Google. Then the next days' Higher or Lower games and the front page's
 * chart, off the same prices. Runs after the morning's lookups. Spends nothing.
 *
 *   node scripts/build-set-boards.mjs --dry-run         # print it, write nothing
 *   node scripts/build-set-boards.mjs --dry-run 151     # and one set in full
 */
import { indexRow, setBoard } from "../apps/public/lib/set-board.js";
import { chartCards, soldBoards } from "../apps/public/lib/market/sold-board.js";
import { CHART_ROW, LOOK_COLUMNS, PLAY_ROW, PUBLISHED_ROW, RANKED_ROW, SETS_ROW, lookOf } from "../apps/public/lib/set-board-store.js";
import { findPublished, loadAllSets, pricedCards, publishedCards, serverCard } from "../apps/public/lib/card-page.js";
import { priceCard } from "../apps/public/lib/price.js";
import { gradingBoard } from "../apps/public/lib/grading.js";
import { receiptsBoard } from "../apps/public/lib/receipts.js";
import { addRanked, rankedEntries } from "../apps/public/lib/ranked-cards.js";
import { findUpcoming, upcomingSets } from "../apps/public/lib/upcoming.js";
import { planGames, playable } from "../apps/public/lib/play-pick.js";
import { londonDay } from "../apps/public/lib/play.js";
import { chunks, makeRest, pool } from "./lib/rest.mjs";

const args = process.argv.slice(2), dry = args.includes("--dry-run"), show = args.filter((a) => !a.startsWith("--"));
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const { call, keyset, upsert } = makeRest(url, key), gbp = (p) => `£${(p / 100).toFixed(2)}`;

const [items, looks] = await Promise.all([
  keyset("post_items", "id,q,name,number,set_slug,set_name,rarity,image,released,pence", "kind=eq.card&lang=eq.en&q=not.is.null", "id"),
  keyset("sold_cards", LOOK_COLUMNS, "", "id")
]).catch((err) => { if (!err.missing) throw err; console.log("::warning::The set list needs migrations 053 and 054."); process.exit(0); });
const by = new Map(looks.map((r) => [Number(r.id), lookOf(r)]));
const all = [...Map.groupBy(items.filter((x) => x.set_slug), (x) => x.set_slug)].map(([slug, xs]) => ({ slug, name: xs[0].set_name, released: xs[0].released, ...setBoard(xs.map((x) => ({ ...x, id: Number(x.id) })), by) }));
// Sales of a set that isn't out are pre-orders, so nothing in it is ranked until it is.
const ready = all.filter((b) => b.ready && findUpcoming(b.slug)?.out !== false).sort((a, b) => b.totalPence - a.totalPence || (a.slug < b.slug ? -1 : 1));
console.log(`${ready.length} of ${all.length} sets have a ranking · ${ready.filter((b) => b.top.length === 20).length} with a full 20 · ${ready.reduce((n, b) => n + b.top.length, 0)} cards ranked`);
// A set we gave a page before it was out, that arrived under another name, would leave that page waiting for ever.
for (const s of upcomingSets(Date.now() - 21 * 864e5)) if (s.out && !all.some((b) => b.slug === s.slug)) console.log(`::warning::${s.name} has been out three weeks and no cards have arrived for /set/${s.slug}. Check the name in apps/public/lib/upcoming.js against Cardmarket's.`);
// Added to, never rebuilt: see lib/ranked-cards.js. A read that fails throws, so it can't be started again from nothing.
const before = (await call(`post_facets?select=payload&id=eq.${RANKED_ROW}`))[0]?.payload || null;
const ranked = addRanked(before, ready, findPublished), pages = rankedEntries(ranked);
console.log(`${pages.length} cards have a page of their own off these, ${pages.length - rankedEntries(before).length} of them new, beside the ${publishedCards().length} by hand`);
// A read that fails throws here too: starting again from nothing would change today's game.
const games = async () => {
  const saved = (await call(`post_facets?select=payload&id=eq.${PLAY_ROW}`))[0]?.payload || null;
  const cards = playable(items.filter((x) => findUpcoming(x.set_slug)?.out !== false).map((x) => ({ ...x, id: Number(x.id) })), by), plan = planGames(saved, cards);
  console.log(`Higher or Lower: ${cards.length} cards we'd stake an answer on · games saved up to ${plan.days.at(-1)?.day || "none, too few fair pairs"}`);
  return plan;
};
const chart = async () => {
  const cards = chartCards(items.filter((x) => findUpcoming(x.set_slug)?.out !== false).map((x) => ({ ...x, id: Number(x.id) })), by), sales = new Map();
  await pool(chunks(cards.map((c) => c.id), 40), 4, async (ids) => {
    for (let from = 0; ; from += 1000) {
      const page = await call(`sold_sales?select=card_id,sold_on,pence&uk=is.true&card_id=in.(${ids.join(",")})&order=card_id,item_id,sold_on&limit=1000&offset=${from}`);
      for (const s of page) { const id = Number(s.card_id); if (!sales.has(id)) sales.set(id, []); sales.get(id).push(s); }
      if (page.length < 1000) return;
    }
  });
  const b = soldBoards(cards, sales);
  console.log(`front page chart: ${b?.cards || 0} of ${cards.length} cards have enough UK sales to say which way they went`);
  return b;
};
// The site's own reads, with the one key this job has.
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= key;
/** /grading and /receipts, off every published card. Null unless all of them were read: half a total isn't one. */
const sums = async () => {
  const { complete, grading, receipts } = await loadAllSets({ budgetMs: Infinity, gradingBudgetMs: Infinity }), r = receiptsBoard({ complete, receipts });
  console.log(`receipts: ${r.looked} results for ${r.cards} cards, ${r.counted} counted · grading: ${gradingBoard({ grading }).rows.length} listed${complete ? "" : " · not every card could be read"}`);
  return complete && receipts.length ? { complete, grading, receipts } : null;
};
if (dry) {
  await sums();
  const b = await chart();
  for (const c of [...(b?.boards.all.up.slice(0, 8) || []), ...(b?.boards.all.down.slice(0, 8) || [])]) console.log(`  ${`${Math.round(c.pct * 100)}%`.padStart(5)}  ${gbp(c.pence)}  ${c.name} ${c.number}, ${c.set}`);
  for (const d of (await games()).days.slice(-1)) d.rounds.forEach(([a, b]) => console.log(`  ${d.day}  ${a.name} ${a.number} ${gbp(a.pence)} on ${a.used}  or  ${b.name} ${b.number} ${gbp(b.pence)} on ${b.used}`));
  for (const b of ready) console.log(`  ${b.slug.padEnd(34)} ${String(b.top.length).padStart(2)} ranked, ${String(b.waiting.length).padStart(2)} unranked, ${String(b.more.length).padStart(2)} more · ${gbp(b.totalPence)} · ${b.top[0].name} ${gbp(b.top[0].pence)}`);
  for (const b of all.filter((x) => show.includes(x.slug))) {
    console.log(`\n${b.name}`);
    b.top.forEach((c, i) => console.log(`  ${String(i + 1).padStart(2)} ${gbp(c.pence).padStart(9)} on ${c.used}, guide ${gbp(c.guidePence)}  ${c.name} ${c.number}`));
    b.waiting.forEach((c) => console.log(`   - guide ${gbp(c.guidePence)}, ${c.name} ${c.number}`));
  }
  // The pages as the site would build them: a price in each, and the same one as its set page.
  const priced = await pricedCards(ranked), on = new Map(ready.flatMap((b) => b.top).map((c) => [c.q, c]));
  const ours = publishedCards().filter((e) => on.has(e.q) === false && [...on.values()].some((c) => c.id === e.id));
  console.log(`\n${priced.length} card pages would be in the sitemap, ${priced.filter((q) => !findPublished(q)).length} of them new · ${ours.length} cards on both lists under two spellings${ours.length ? `, such as ${ours[0].q}` : ""}`);
  const some = pages.filter((_, i) => i % Math.ceil(pages.length / 150) === 0), blank = [], off = [];
  await pool(some, 6, async (e) => {
    const got = await serverCard(e.q, undefined, ranked), pence = got && priceCard(got.card, got.sold.comps).pence;
    if (pence == null) blank.push(e.q); else if (pence !== on.get(e.q)?.pence) off.push(`${e.q}: page ${gbp(pence)}, set ${gbp(on.get(e.q)?.pence)}`);
  });
  console.log(`tried ${some.length}: ${blank.length} would have no price${blank.length ? ` (${blank.slice(0, 5).join("; ")})` : ""}, ${off.length} differ from the set page`);
  off.slice(0, 15).forEach((x) => console.log(`  ${x}`));
  console.log("dry run: nothing saved."); process.exit(0);
}
// Nothing ranked is a bad read, not an empty shop: yesterday's list stays.
if (!ready.length) { console.log("::warning::No set has a ranking, so the list was left as it was."); process.exit(0); }
const asOf = ready.map((b) => b.to).sort().at(-1);
await upsert("post_facets", [{ id: SETS_ROW, payload: { asOf, sets: ready.map((b) => indexRow(b, b)) }, as_of: asOf }, { id: RANKED_ROW, payload: ranked, as_of: asOf }], "id");
const published = await sums();
if (published) await upsert("post_facets", [{ id: PUBLISHED_ROW, payload: published, as_of: asOf }], "id");
else console.log("::warning::Not every published card could be read, so /grading and /receipts were left as they were.");
const plan = await games();
if (plan.days.length) await upsert("post_facets", [{ id: PLAY_ROW, payload: plan, as_of: asOf }], "id");
const moves = await chart();
// No chart is a bad read too: yesterday's stays.
if (moves) await upsert("post_facets", [{ id: CHART_ROW, payload: moves, as_of: asOf }], "id");
else console.log("::warning::No card had enough sales for the front page's chart, so it was left as it was.");
if (!(plan.days.at(-1)?.day > londonDay())) console.log("::warning::No Higher or Lower game could be made for tomorrow, so /play will say it isn't ready.");
console.log("saved.");
