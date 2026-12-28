/**
 * The list of sets behind /sets and the sitemap: which have a ranking, and what
 * leads each. Runs after the morning's lookups. Spends nothing.
 *
 *   node scripts/build-set-boards.mjs --dry-run         # print it, write nothing
 *   node scripts/build-set-boards.mjs --dry-run 151     # and one set in full
 */
import { indexRow, setBoard } from "../apps/public/lib/set-board.js";
import { LOOK_COLUMNS, SETS_ROW, lookOf } from "../apps/public/lib/set-board-store.js";
import { makeRest } from "./lib/rest.mjs";

const args = process.argv.slice(2), dry = args.includes("--dry-run"), show = args.filter((a) => !a.startsWith("--"));
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const { keyset, upsert } = makeRest(url, key), gbp = (p) => `£${(p / 100).toFixed(2)}`;

const [items, looks] = await Promise.all([
  keyset("post_items", "id,q,name,number,set_slug,set_name,rarity,image,released,pence", "kind=eq.card&lang=eq.en&q=not.is.null", "id"),
  keyset("sold_cards", LOOK_COLUMNS, "", "id")
]).catch((err) => { if (!err.missing) throw err; console.log("::warning::The set list needs migrations 053 and 054."); process.exit(0); });
const by = new Map(looks.map((r) => [Number(r.id), lookOf(r)]));
const all = [...Map.groupBy(items.filter((x) => x.set_slug), (x) => x.set_slug)].map(([slug, xs]) => ({ slug, name: xs[0].set_name, released: xs[0].released, ...setBoard(xs.map((x) => ({ ...x, id: Number(x.id) })), by) }));
const ready = all.filter((b) => b.ready).sort((a, b) => b.totalPence - a.totalPence || (a.slug < b.slug ? -1 : 1));
console.log(`${ready.length} of ${all.length} sets have a ranking · ${ready.filter((b) => b.top.length === 20).length} with a full 20 · ${ready.reduce((n, b) => n + b.top.length, 0)} cards ranked`);
if (dry) {
  for (const b of ready) console.log(`  ${b.slug.padEnd(34)} ${String(b.top.length).padStart(2)} ranked, ${String(b.waiting.length).padStart(2)} unranked, ${String(b.more.length).padStart(2)} more · ${gbp(b.totalPence)} · ${b.top[0].name} ${gbp(b.top[0].pence)}`);
  for (const b of all.filter((x) => show.includes(x.slug))) {
    console.log(`\n${b.name}`);
    b.top.forEach((c, i) => console.log(`  ${String(i + 1).padStart(2)} ${gbp(c.pence).padStart(9)} on ${c.used}, guide ${gbp(c.guidePence)}  ${c.name} ${c.number}`));
    b.waiting.forEach((c) => console.log(`   - guide ${gbp(c.guidePence)}, ${c.looked ? "too few sales or too far out" : "not looked up"}  ${c.name} ${c.number}`));
  }
  console.log("dry run: nothing saved."); process.exit(0);
}
// Nothing ranked is a bad read, not an empty shop: yesterday's list stays.
if (!ready.length) { console.log("::warning::No set has a ranking, so the list was left as it was."); process.exit(0); }
const asOf = ready.map((b) => b.to).sort().at(-1);
await upsert("post_facets", [{ id: SETS_ROW, payload: { asOf, sets: ready.map((b) => indexRow(b, b)) }, as_of: asOf }], "id");
console.log("saved.");
