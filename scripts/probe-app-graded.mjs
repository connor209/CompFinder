/**
 * What would eBay's own Graded condition do to the app's house prices?
 *
 *   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/probe-app-graded.mjs
 *
 * Or Actions > Probe: other sets and unread slabs. eBay's Graded condition
 * reaches us as "New (other)" (apps/public/lib/strays.js). The app doesn't read
 * it. READ-ONLY: two tables, no writes, no SoldComps request.
 *
 * 1. Every card in the cached searches that names its number and set, priced by
 *    evaluateCard() as the route does, with those sales and without them.
 * 2. Add copies batches: the sales already counted there, by eBay item number.
 */
import { writeFileSync } from "node:fs";
import { compKey, evaluateCard, normaliseCard, planCard } from "../apps/app/lib/batch-comps.js";
import { housePrice, resolveRules, rulesForGame } from "../apps/app/lib/house-pricing.js";
import { labCardFor } from "../apps/app/lib/lab-pricing.js";
import { planTitleCard } from "../apps/app/lib/title-comps.js";

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, ""), key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."); process.exit(2); }
const headers = { apikey: key, Authorization: `Bearer ${key}` };
const get = async (path, extra = {}) => { const r = await fetch(`${url}/rest/v1/${path}`, { headers: { ...headers, ...extra } }); if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`); return r; };
const lines = [], say = (s = "") => { lines.push(s); console.log(s); };
const gbp = (p) => (p == null ? "no price" : `£${(p / 100).toFixed(2)}`);
const graded = (c) => /^new \(other\)$/i.test(String(c.condition || "").trim());
const SAYS = /\b(?:psa|cgc|bgs|beckett|sgc|ace|tag|ags|pgs|pg|gma|pcg|graded|grading|slab\w*|gem\s*mint)\b/i, RAW = /\b(?:un|non[\s-]?|not\s+)graded\b|\braw\b/i;

const total = Number((await get("app_comp_cache?select=cache_key&sold=eq.true&limit=1", { Prefer: "count=exact" })).headers.get("content-range").split("/")[1]);
const starts = Array.from({ length: Math.ceil(total / 60) }, (_, i) => i * 60), searches = [];
await Promise.all(Array.from({ length: 5 }, async () => {
  while (starts.length) {
    const at = starts.shift(), rows = await (await get(`app_comp_cache?select=cache_key,query,fetched_at,payload&sold=eq.true&order=cache_key.asc&limit=60&offset=${at}`)).json();
    for (const r of rows) searches.push({ query: r.query, at: r.fetched_at, comps: r.payload?.comps || [] });
  }
}));

// --- the mark itself -------------------------------------------------------
const byId = new Map(), quiet = [];
for (const s of searches) for (const c of s.comps) { const id = compKey(c); if (!byId.has(id)) { byId.set(id, c); if (graded(c) && !SAYS.test(c.title || "")) quiet.push(c); } }
const marked = [...byId.values()].filter(graded);
say(`# eBay's Graded condition in the app's house pricing\n\n${searches.length} searches, ${byId.size} different sales, ${marked.length} marked graded. ${marked.length - quiet.length} say so in the title, ${quiet.length} don't, ${marked.filter((c) => RAW.test(c.title || "")).length} say raw or ungraded.\n`);
say("Marked graded with nothing in the title, every tenth:");
quiet.filter((_, i) => i % Math.max(1, Math.floor(quiet.length / 40)) === 0).slice(0, 40).forEach((c) => say(`- ${gbp(c.itemPricePence + (c.postagePence || 0))} ${c.title}`));

// --- cards out of the searches ---------------------------------------------
const cards = new Map();
for (const s of searches) {
  let plan;
  try { ({ plan } = planTitleCard({ title: s.query })); } catch { continue; }
  if (!plan.baseName || !plan.number) continue;
  const k = [plan.baseName, String(plan.number).split("/")[0], [...plan.variantKeys].sort(), plan.card.language || "", Boolean(plan.settings?.subjectReverse)].join("|").toLowerCase();
  const had = cards.get(k) || { plans: [], comps: new Map() };
  had.plans.push({ plan, q: s.query });
  for (const c of s.comps) if (!had.comps.has(compKey(c))) had.comps.set(compKey(c), c);
  cards.set(k, had);
}
const rows = [];
let slabCards = 0, unset = 0, broke = 0;
for (const { plans, comps } of cards.values()) {
  const full = plans.filter((p) => p.plan.set && (String(p.plan.number).includes("/") || p.plan.promo)).sort((a, b) => b.q.length - a.q.length)[0];
  if (!full) { unset++; continue; }
  if (full.plan.settings?.subjectGrade) { slabCards++; continue; }
  const list = [...comps.values()];
  try {
    const a = evaluateCard(full.plan, list), b = evaluateCard(full.plan, list.filter((c) => !graded(c)));
    const ids = new Set(b.sales.map((s) => s.item_id));
    const gone = a.sales.filter((s) => graded(byId.get(String(s.item_id)) || list.find((c) => c._source?.itemId === s.item_id) || {}));
    rows.push({ label: full.q, game: full.plan.game || "pokemon?", a: a.suggested_pence, b: b.suggested_pence, na: a.n_comps, nb: b.n_comps, da: a.decision, db: b.decision, gone, back: b.sales.filter((s) => !a.sales.some((x) => x.item_id === s.item_id)).length, ids });
  } catch { broke++; }
}
function print(title, all) {
  const hit = all.filter((r) => r.gone.length), both = hit.filter((r) => r.a != null && r.b != null), pct = (r) => Math.abs(r.b / r.a - 1);
  const lost = hit.filter((r) => r.a != null && r.b == null), down = both.filter((r) => r.b < r.a), up = both.filter((r) => r.b > r.a);
  say(`\n## ${title}\n${all.length} cards, ${all.filter((r) => r.a != null).length} with a price. **${hit.length} counted a sale marked graded** (${hit.reduce((n, r) => n + r.gone.length, 0)} sales).`);
  say(`Price: ${down.length} down, ${up.length} up, ${both.length - down.length - up.length} the same, ${lost.length} lose their price. ${both.filter((r) => pct(r) >= 0.1).length} move by 10% or more, ${both.filter((r) => pct(r) >= 0.25).length} by 25% or more.`);
  for (const [name, lo, hi] of [["under £5", 0, 500], ["£5 to £20", 500, 2000], ["£20 and over", 2000, Infinity]]) { const b = all.filter((r) => r.a != null && r.a >= lo && r.a < hi), h = b.filter((r) => r.gone.length); say(`- ${name}: ${b.length} cards, ${h.length} hit, ${h.filter((r) => r.b != null && r.b !== r.a).length} change price`); }
  if (hit[0]?.da) { const m = {}; hit.filter((r) => r.da !== r.db).forEach((r) => { m[`${r.da} to ${r.db}`] = (m[`${r.da} to ${r.db}`] || 0) + 1; }); say(`Decision changes: ${JSON.stringify(m)}`); }
  say("Biggest moves:");
  [...both].filter((r) => r.a !== r.b).sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a)).slice(0, 30).concat(lost.slice(0, 20)).forEach((r) => say(`- **${r.label}** ${gbp(r.a)} (${r.na}) to ${gbp(r.b)} (${r.nb}): ${r.gone.slice(0, 3).map((g) => `£${g.total} ${g.title}`).join(" / ")}`));
  if (up.length) { say("Up:"); up.slice(0, 12).forEach((r) => say(`- **${r.label}** ${gbp(r.a)} to ${gbp(r.b)}: ${r.gone.slice(0, 3).map((g) => `£${g.total} ${g.title}`).join(" / ")}`)); }
}
print("Cards out of the cached searches, priced again", rows);
say(`\nNot priced: ${unset} with no set in any search, ${slabCards} slabs, ${broke} that failed.`);

// --- Add copies ------------------------------------------------------------
const RULES = resolveRules(), lab = [];
let seen = 0, known = 0;
for (const b of await (await get("lab_batches?select=rows")).json()) for (const r of b.rows || []) {
  const ev = r?.comps?.evidence;
  if (!Array.isArray(ev)) continue;
  const plan = planCard(normaliseCard(labCardFor(r)));
  if (plan.settings?.subjectGrade) continue;
  const counted = ev.filter((e) => e.counted);
  seen += counted.length;
  const cond = counted.map((e) => byId.get(String(e.id)));
  known += cond.filter(Boolean).length;
  const price = (l) => housePrice(l.map((e) => ({ itemPricePence: Math.round(e.price * 100), postagePence: Math.round((e.postage || 0) * 100) })), r.condition || "NM", rulesForGame(RULES, r.comps.game || r.card?.game || "")).suggestedPence;
  const gone = counted.filter((_, i) => cond[i] && graded(cond[i])), kept = counted.filter((e) => !gone.includes(e));
  lab.push({ label: [r.cardName, r.cardNumber, r.set].filter(Boolean).join(" "), a: price(counted), b: price(kept), na: counted.length, nb: kept.length, gone });
}
print("Add copies batches", lab);
say(`\n${known} of ${seen} counted sales there could be matched to a condition.`);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"), { flag: "a" });
