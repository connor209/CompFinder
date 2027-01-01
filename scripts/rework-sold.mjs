/**
 * Works the sold tracker's kept prices out again from the searches we already
 * hold, so set pages, the front page's chart and Higher or Lower give the card
 * page's answer. Spends no lookups: it never asks for a price, only reads saved ones.
 *
 *   node scripts/rework-sold.mjs             # if a pricing rule changed, a card moved or somebody searched one
 *   node scripts/rework-sold.mjs --all       # everything, whatever has changed
 *   node scripts/rework-sold.mjs --dry-run   # say what would change, save nothing
 *
 * It also takes in what visitors searched since yesterday (searchedSince()), so a card
 * somebody has already had looked up isn't paid for again, and its sales are kept after
 * the saved search is replaced. Runs each morning before the lookups (track-sold.yml).
 */
import { cacheKeyFor } from "../apps/public/lib/cache-key.js";
import { cardFromRow, queryForCard } from "../apps/public/lib/card-query.js";
import { KEPT_DAYS } from "../apps/public/lib/budget.js";
import { cardsOfSet } from "../apps/public/lib/set-cards.js";
import { REWORK_ROW } from "../apps/public/lib/set-board-store.js";
import { DEFAULT_SOLD_WINDOW } from "../apps/public/lib/windows.js";
import { fingerprint } from "./lib/fingerprint.mjs";
import { chunks, makeRest, pool } from "./lib/rest.mjs";
import { readLook, searchedSince, toRework, tooManyLost } from "./lib/track-sold.mjs";

const dry = process.argv.includes("--dry-run"), all = process.argv.includes("--all");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const { call, keyset, upsert, remove } = makeRest(url, key), gbp = (p) => (p == null ? "no price" : `£${(p / 100).toFixed(2)}`);

const [looks, items, saved] = await Promise.all([
  keyset("sold_cards", "id,q,pence,used,looked_at", "", "id"),
  keyset("post_items", "id,q", "kind=eq.card&lang=eq.en&q=not.is.null", "id"),
  call(`post_facets?select=payload&id=eq.${REWORK_ROW}`)
]).catch((err) => { if (!err.missing) throw err; console.log("::warning::Kept prices need migrations 053 and 054."); process.exit(0); });
const rules = fingerprint(["apps/public/lib/price.js", "apps/public/lib/grading.js", "apps/public/lib/card-query.js"]), changed = saved[0]?.payload?.rules !== rules;
const { ids: again, moved } = toRework(looks, items, { everything: all || changed }), had = new Map(looks.map((l) => [Number(l.id), l]));

// Every English card we could have been asked for, and the searches saved lately. One product a search: ours if we keep one, then the one with a page.
const rows = await keyset("card_catalog", "cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game", "game=eq.pokemon");
const byId = new Map(rows.map((r) => [Number(r.cardmarket_id), r])), known = new Map(), taken = new Set();
const english = new Set(items.map((x) => byId.get(Number(x.id))?.expansion).filter(Boolean));
const know = (ids) => { const now = []; for (const id of ids) { const row = byId.get(id); if (!row || known.has(id)) continue; const k = cacheKeyFor(queryForCard(cardFromRow(row)), true, DEFAULT_SOLD_WINDOW); if (!taken.has(k)) { known.set(id, k); now.push(k); } } now.forEach((k) => taken.add(k)); };
know(looks.map((l) => Number(l.id)));
know(items.map((x) => Number(x.id)));
for (const [set, xs] of Map.groupBy(rows, (r) => r.expansion)) if (english.has(set)) know(cardsOfSet(xs).map((c) => c.id));
const saves = new Map();
for (let after = ""; ;) {
  const page = await call(`soldcomps_cache?select=cache_key,fetched_at&sold=is.true&cache_key=gt.${after}&fetched_at=gte.${new Date(Date.now() - KEPT_DAYS * 86400000).toISOString()}&order=cache_key.asc&limit=1000`);
  if (!page.length) break;
  page.forEach((r) => saves.set(r.cache_key, r.fetched_at));
  after = page.at(-1).cache_key;
}
const searched = searchedSince(looks, known, saves), ids = [...new Set([...again, ...searched])];
console.log(`${searched.length} cards looked up on the site since we last kept their price, ${searched.filter((id) => !had.get(id)?.looked_at).length} of them new to us`);
console.log(`${looks.length} kept prices · the pricing rules have ${changed ? "changed" : "not changed"} since the last time · ${moved.length} cards whose search is held under another product · working out ${ids.length}`);
if (!ids.length) process.exit(0);

const cards = (await pool(chunks(ids, 150), 6, (some) => call(`card_catalog?select=cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game&cardmarket_id=in.(${some})`))).flat().map(cardFromRow);
const out = [];
let gone = 0;
await pool(chunks(cards, 20), 4, async (some) => {
  const by = new Map(some.map((c) => [c.id, cacheKeyFor(queryForCard(c), true, DEFAULT_SOLD_WINDOW)]));
  const rows = new Map((await call(`soldcomps_cache?select=cache_key,payload,fetched_at&cache_key=in.(${[...new Set(by.values())]})`)).map((r) => [r.cache_key, r]));
  for (const c of some) {
    const r = rows.get(by.get(c.id)), was = had.get(Number(c.id));
    // Older than the look we kept, so it can't be what that price came from.
    if (!r?.payload?.comps || (was?.looked_at && Date.parse(r.fetched_at) < Date.parse(was.looked_at) - 3600000)) { gone++; continue; }
    out.push({ was, name: queryForCard(c), ...readLook(c, r.payload, new Date(r.fetched_at)) });
  }
});
const priced = out.filter((o) => o.was?.pence != null), lost = priced.filter((o) => o.row.pence == null), different = priced.filter((o) => o.row.pence != null && Math.abs(o.row.pence / o.was.pence - 1) >= 0.01);
console.log(`${out.length} worked out, ${gone} with no saved search to use · ${different.length} prices changed by 1% or more, ${lost.length} lost, ${out.filter((o) => o.was?.pence == null && o.row.pence != null).length} new`);
[...different].sort((a, b) => Math.abs(Math.log(b.row.pence / b.was.pence)) - Math.abs(Math.log(a.row.pence / a.was.pence))).slice(0, dry ? 120 : 25).forEach((o) => console.log(`  ${gbp(o.was.pence)} to ${gbp(o.row.pence)}  ${o.name}`));
lost.slice(0, 15).forEach((o) => console.log(`  ${gbp(o.was.pence)} to no price  ${o.name}`));
if (tooManyLost(priced.length, lost.length)) { console.log("::error::That many prices going at once looks like a fault, so nothing was saved."); process.exit(1); }
if (dry) { console.log("dry run: nothing saved."); process.exit(0); }

await pool(chunks(out.map((o) => o.row), 200), 3, (rows) => upsert("sold_cards", rows, "id"));
await pool(chunks(out.flatMap((o) => o.sales), 1000), 3, (rows) => upsert("sold_sales", rows, "card_id,item_id,sold_on"));
await pool(out.filter((o) => o.dropped.length), 6, (o) => remove("sold_sales", `card_id=eq.${o.row.id}&item_id=in.(${o.dropped.join(",")})`));
// Last, so a run that stops partway is done again.
if (all || changed) await upsert("post_facets", [{ id: REWORK_ROW, payload: { rules, at: new Date().toISOString() }, as_of: new Date().toISOString().slice(0, 10) }], "id");
console.log("saved.");
