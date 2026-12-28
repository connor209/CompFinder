/**
 * What do the two sale guards do to batches already priced?
 *
 *   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/probe-sale-guards.mjs [--out sale-guards.json] [--max-cache 20000]
 *   node scripts/probe-sale-guards.mjs --from saved.json     # no database
 *
 * Or Actions > Probe: other sets and unread slabs > Run workflow.
 *
 * apps/app/lib/sale-guards.js leaves out a slab core reads as a raw copy, and
 * our number printed over another set's total. This runs that same code over
 * what is stored. READ-ONLY: three tables, no writes, no SoldComps request.
 *
 * 1. lab_batches: every Add copies card with its sales, and the house price of
 *    the counted ones with and without what the guards take. How many cards
 *    move, which way, and which would lose their price.
 * 2. price_batch_items: the same over the old Batch screen's saved runs, which
 *    hold a title and not a card, so the set rule cannot apply there.
 * 3. app_comp_cache: every cached title, for the slab wording alone. What the
 *    app calls a slab, and what Last Comp's rule would and the app won't.
 *
 * It re-prices the counted sales. It doesn't re-run the engine, whose outlier
 * cut could fall elsewhere once a dear slab has gone. A card priced after the
 * guards shipped has nothing left to take, and is counted apart.
 *
 * `--from` reads { lab_batches, price_batch_items, app_comp_cache } from a file.
 * No account ids or SKUs are printed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { normaliseCard, planCard } from "../apps/app/lib/batch-comps.js";
import { housePrice, resolveRules, rulesForGame } from "../apps/app/lib/house-pricing.js";
import { labCardFor } from "../apps/app/lib/lab-pricing.js";
import { guardFor, guardSales, isUnreadSlab } from "../apps/app/lib/sale-guards.js";
import { missedSlab } from "../apps/app/lib/slabs.js";
import { planTitleCard } from "../apps/app/lib/title-comps.js";

const args = process.argv.slice(2);
const arg = (k, d = null) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const out = arg("--out"), from = arg("--from"), maxCache = Number(arg("--max-cache", 20000));
const saved = from ? JSON.parse(readFileSync(from, "utf8")) : null;

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!saved && (!url || !key)) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or pass --from <file>."); process.exit(2); }

async function readAll(table, query, page, cap = Infinity) {
  if (saved) return (saved[table] || []).slice(0, cap);
  const rows = [];
  for (let at = 0; at < cap; at += page) {
    const res = await fetch(`${url}/rest/v1/${table}?${query}`, { headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${at}-${at + page - 1}` } });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
    const got = await res.json();
    rows.push(...got);
    if (got.length < page) break;
  }
  return rows;
}

const RULES = resolveRules();
const price = (sales, condition, game) => housePrice(sales.map((s) => ({ itemPricePence: s.item, postagePence: s.post })), condition || "NM", rulesForGame(RULES, game)).suggestedPence;
const gbp = (p) => (p == null ? "no price" : `£${(p / 100).toFixed(2)}`);
const lines = [];
const say = (s = "") => { lines.push(s); console.log(s); };
const report = {};
let broken = false;

/** One stored card: what the guards take from its counted sales, and the price either side. */
function judge({ label, plan, sales, condition, game, picked = false }) {
  const taken = guardSales(plan, sales);
  const counted = sales.filter((s) => s.counted);
  const gone = counted.filter((s) => taken.has(s)).map((s) => ({ why: taken.get(s).exclusionReason, title: s.title, pence: s.item + s.post }));
  return {
    label, counted: counted.length, gone, picked, setRule: Boolean(plan.guard?.set), pokemon: Boolean(plan.guard?.pokemon),
    before: price(counted, condition, game), after: price(counted.filter((s) => !taken.has(s)), condition, game)
  };
}

function print(title, cards) {
  const hit = cards.filter((c) => c.gone.length);
  const lost = hit.filter((c) => c.before != null && c.after == null);
  const priced = hit.filter((c) => c.before != null && c.after != null);
  const up = priced.filter((c) => c.after > c.before), down = priced.filter((c) => c.after < c.before);
  const n = (why) => hit.filter((c) => c.gone.some((g) => g.why === why)).length;
  const t = {
    cards: cards.length, pokemon: cards.filter((c) => c.pokemon).length, setRuleApplies: cards.filter((c) => c.setRule).length,
    hit: hit.length, slab: n("graded"), otherSet: n("otherSet"), up: up.length, down: down.length, same: priced.length - up.length - down.length,
    lost: lost.length, pickedAnyway: hit.filter((c) => c.picked).length
  };
  say(`## ${title}`);
  say(`${t.cards} cards with sales on file, ${t.pokemon} of them Pokemon for certain. The set rule can apply to ${t.setRuleApplies} (a bare number, an English set we hold a total for).`);
  say(`${t.hit} counted a sale the guards take: ${t.slab} a slab, ${t.otherSet} another set's card.`);
  say(`Price: ${t.up} up, ${t.down} down, ${t.same} unchanged. **${t.lost} would lose their price.** ${t.pickedAnyway} are priced from picks somebody made, which the guards never touch.`);
  const gap = (c) => (c.after == null ? Infinity : Math.abs(c.after - (c.before ?? 0)));
  for (const c of [...hit].sort((a, b) => gap(b) - gap(a) || 0)) {
    say(`- **${c.label}**: ${c.gone.length} of ${c.counted} counted, ${gbp(c.before)} to ${gbp(c.after)}${c.picked ? " (picked by hand)" : ""}`);
    for (const g of c.gone.slice(0, 6)) say(`    - ${g.why}: ${g.title} (${gbp(g.pence)})`);
  }
  say();
  return { ...t, detail: hit };
}

async function section(name, title, run) {
  try { report[name] = await run(); } catch (e) { broken = true; say(`## ${title}\nCould not be read, so this says nothing: ${e.message}\n`); }
}

const pounds = (n) => Math.round((Number(n) || 0) * 100);

await section("lab", "Add copies batches", async () => {
  const cards = [];
  let since = 0;
  for (const b of await readAll("lab_batches", "select=id,rows&order=id.asc", 20)) {
    for (const r of Array.isArray(b.rows) ? b.rows : []) {
      const ev = r?.comps?.evidence;
      if (!Array.isArray(ev) || !ev.length) continue;
      if (ev.some((e) => !e.counted && (e.reasonCode === "otherSet" || /names a grading company/.test(e.reason || "")))) since++;
      const plan = planCard(normaliseCard(labCardFor(r)));
      cards.push(judge({
        label: [r.cardName, r.cardNumber, r.set].filter(Boolean).join(" ") || r.title, plan, condition: r.condition,
        game: r.comps.game || r.card?.game || "", picked: Array.isArray(r.picks),
        sales: ev.map((e) => ({ title: e.title || "", item: pounds(e.price), post: pounds(e.postage), counted: Boolean(e.counted) }))
      }));
    }
  }
  const t = print("Add copies batches (house rules, the card's own condition)", cards);
  say(`${since} cards were priced after the guards shipped and already leave such a sale out.\n`);
  return { ...t, alreadyGuarded: since };
});

await section("batch", "Batch screen saved runs", async () => {
  const cards = [];
  for (const it of await readAll("price_batch_items", "select=id,title,rec&order=id.asc", 200)) {
    const inc = it.rec?.included;
    if (!Array.isArray(inc) || !inc.length) continue;
    const { plan } = planTitleCard({ title: it.title });
    const sale = (counted) => (c) => ({ title: c.title || "", item: c.itemPricePence || 0, post: c.postagePence || 0, counted });
    cards.push(judge({ label: it.title, plan, sales: [...inc.map(sale(true)), ...(it.rec.excluded || []).map(sale(false))], condition: "NM", game: "" }));
  }
  return print("Batch screen saved runs (re-worked by the house rules at NM, not the engine's own figure)", cards);
});

await section("cache", "Cached searches", async () => {
  const rows = await readAll("app_comp_cache", "select=cache_key,query,payload&sold=eq.true&order=cache_key.asc", 100, maxCache);
  const seen = new Set(), slabs = [], refused = [];
  const any = guardFor({ game: "pokemon" });
  for (const r of rows) for (const c of r.payload?.comps || []) {
    const t = String(c.title || "");
    if (!t || seen.has(t)) continue;
    seen.add(t);
    if (isUnreadSlab(t, any)) slabs.push(t);
    else if (missedSlab(t, {})) refused.push(t);
  }
  say(`## Every cached search (${rows.length}${rows.length >= maxCache ? ", capped" : ""}, ${seen.size} titles, every game)`);
  say(`${slabs.length} read as a slab core misses. Read these for false positives; a card in another game, or an ACE SPEC, is not judged when it is priced.`);
  for (const t of slabs.slice(0, 80)) say(`- ${t}`);
  say(`\n${refused.length} more that Last Comp's rule would take and the app leaves in, because the words are a seller talking a raw card up:`);
  for (const t of refused.slice(0, 40)) say(`- ${t}`);
  say();
  return { searches: rows.length, titles: seen.size, slabs, refused };
});

if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `# Other sets and unread slabs\n\n${lines.join("\n")}\n`, { flag: "a" });
if (out) writeFileSync(out, JSON.stringify({ probedAt: new Date().toISOString(), ...report }, null, 2));
if (broken) process.exitCode = 1;
