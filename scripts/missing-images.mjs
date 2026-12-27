/**
 * What Last Comp has a price for and no picture of, dearest first. Reads only.
 *
 *   node scripts/missing-images.mjs              # £5 and over
 *   node scripts/missing-images.mjs --min 20     # pounds
 *   node scripts/missing-images.mjs --csv f.csv  # and every one, at any price, as a spreadsheet
 */
import { writeFileSync } from "node:fs";
import { makeRest, pool, chunks } from "./lib/rest.mjs";

const at = process.argv.indexOf("--min"), min = at > 0 ? Number(process.argv[at + 1]) : 5;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
if (!(min >= 0)) { console.error("--min wants a price in pounds."); process.exit(1); }

const { call, keyset } = makeRest(url, key);
const every = await keyset("post_items", "id,kind,lang,name,number,set_name,released,image,pence", "", "id");
const all = every.filter((r) => r.pence >= min * 100);
const gbp = (p) => `£${(p / 100).toFixed(2)}`;
const GROUPS = [["English cards", (r) => r.kind === "card" && r.lang === "en"], ["Japanese cards", (r) => r.kind === "card" && r.lang === "ja"], ["Sealed", (r) => r.kind === "sealed"]];
console.log(`Priced at ${gbp(min * 100)} and over, with no picture:`);
for (const [label, is] of GROUPS) {
  const rows = all.filter(is), none = rows.filter((r) => !r.image).sort((a, b) => b.pence - a.pence);
  console.log(`\n${label}: ${none.length} of ${rows.length}`);
  const sets = [...Map.groupBy(none, (r) => r.set_name || "no set")].sort((a, b) => b[1].reduce((n, r) => n + r.pence, 0) - a[1].reduce((n, r) => n + r.pence, 0));
  console.log("  by set, most money first:");
  sets.slice(0, 40).forEach(([name, xs]) => console.log(`    ${String(xs.length).padStart(4)} of ${String(rows.filter((r) => (r.set_name || "no set") === name).length).padStart(4)}  ${name}`));
  if (sets.length > 40) console.log(`    and ${sets.length - 40} more sets`);
  console.log("  dearest:");
  none.slice(0, 40).forEach((r) => console.log(`    ${gbp(r.pence).padStart(10)}  ${r.name} ${r.number || ""} · ${r.set_name || "no set"} · ${r.id}`));
}

const csv = process.argv.indexOf("--csv");
if (csv > 0) {
  const none = every.filter((r) => !r.image).sort((a, b) => b.pence - a.pence);
  const rows = (await pool(chunks(none.map((r) => r.id), 200), 6, (ids) => call(`card_catalog?select=cardmarket_id,name,collector_number,expansion,expansion_code&cardmarket_id=in.(${ids})`))).flat();
  const cat = new Map(rows.map((r) => [Number(r.cardmarket_id), r]));
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = none.map((r) => { const c = cat.get(Number(r.id)) || {}; return [(r.pence / 100).toFixed(2), r.kind, r.lang, r.name, r.number, r.set_name, c.expansion_code, c.name, c.collector_number, c.expansion, r.id].map(cell).join(","); });
  writeFileSync(process.argv[csv + 1], ["price,kind,language,name,number,set,set_code,catalogue_name,catalogue_number,catalogue_set,cardmarket_id", ...lines].join("\n"));
  console.log(`\n${none.length} in the spreadsheet.`);
}
