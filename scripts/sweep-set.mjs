/**
 * Every card in a set, on eBay UK sold prices, with as few searches as it takes.
 *
 *   node scripts/sweep-set.mjs --set "Prismatic Evolutions" --dry-run          # the searches, nothing looked up
 *   node scripts/sweep-set.mjs --set "Prismatic Evolutions" --limit 60 --gaps 10
 *   node scripts/sweep-set.mjs --set "Prismatic Evolutions" --limit 60 --save  # and keep the prices (migration 067)
 *   node scripts/sweep-set.mjs --due --save                                    # each morning: what is due, across the era
 *
 * A dozen cards a search, one lookup each, by kind of card: the valuable ones,
 * ordinary copies, reverse holos, ball patterns, and what "pick your card" lists
 * charge (scripts/lib/bulk-sold.mjs has the reasons). It prints how many came out
 * with a price and how they compare with the ones we keep.
 *
 * --room 600 goes past that half, for a catch-up somebody asked for by hand. The
 * days left in the month still keep their visitors' lookups (KEEP_FREE besides).
 *
 * --again redoes what was looked up in the last 20 hours, for when a rule changed:
 * the searches are still held, so it costs next to nothing. Without --save it only
 * says which prices would change.
 *
 * --guides goes with --due: only the sets we read "pick your card" lists for
 * (scripts/lib/guide-sets.mjs). --set with one of those reads its lists alone.
 *
 * --due does whole passes until its share of the day's lookups is used, before the
 * tracker, which takes what is left. Valuable cards weekly, the rest monthly. The
 * share is half for Scarlet & Violet alone, and 70% from FULL_FROM (13 January
 * 2027), when every other English set joins in. --full plans as if it were that day.
 *
 * Set and card pages show what it keeps (apps/public/lib/printings.js). Actions: "Sweep a set with shared searches",
 * and every morning in "Track eBay sold prices".
 */
import { cardFromRow, queryForCard } from "../apps/public/lib/card-query.js";
import { MIN_UK_SALES, priceCard } from "../apps/public/lib/price.js";
import { DEFAULT_SOLD_WINDOW } from "../apps/public/lib/windows.js";
import { auditHeaders } from "./lib/audit-headers.mjs";
import { gaugesFrom, listKind } from "../apps/public/lib/price-gauge.js";
import { HELD_A_DAY, daysLeft, ours } from "../apps/public/lib/budget.js";
import { DAILY_LIMIT, leftToday } from "./lib/track-sold.mjs";
import { ERA, FULL_FROM, FULL_SETS, VALUABLE, cardsOf, dueSweeps, fromKept, gapsIn, gaugeSearches, handOn, isLow, passesFor, salesOf, totalOf } from "./lib/bulk-sold.mjs";
import { cacheKeyFor } from "../apps/public/lib/cache-key.js";
import { UK_SELLERS } from "../apps/public/lib/uk-only.js";
import { GUIDE_SETS, TRIED_SETS, eraGuides, guideSearches, listIsFor } from "./lib/guide-sets.mjs";
import { chunks, makeRest, pool } from "./lib/rest.mjs";
import { lookups } from "./lib/usage.mjs";

const args = process.argv.slice(2), argOf = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const limit = Number(argOf("--limit") || 60), gaps = Number(argOf("--gaps") || 0), dry = args.includes("--dry-run"), save = args.includes("--save"), auto = args.includes("--due"), again = args.includes("--again"), guides = args.includes("--guides"), room = Number(argOf("--room") || 0), KEEP_FREE = 500, FULL_SHARE = 0.7;
const stop = (why) => { console.error(`::error::${why}`); process.exit(1); };
const pounds = (p) => `£${(p / 100).toFixed(2)}`, wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (!Number.isInteger(limit) || limit < 1 || limit > 120) stop("--limit wants a whole number up to 120.");
if (!Number.isInteger(gaps) || gaps < 0 || gaps > 60) stop("--gaps wants a whole number up to 60.");
if (!Number.isInteger(room) || room < 0 || room > 700 || (room && !auto)) stop("--room wants a whole number up to 700, with --due.");
if (guides && !auto) stop("--guides goes with --due.");
if (args.includes("--full") && !dry) stop("--full is for looking at the plan, so it goes with --dry-run.");
if (again && !auto) stop("--again goes with --due.");
// The lists can be looked at first: they are held for a day, so saving them after costs nothing more.
if (auto && !save && !dry && !again && !guides) stop("--due keeps what it finds, so it goes with --save.");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) stop("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
const BASE = (process.env.PUBLIC_SITE_URL || "https://comp-finder-public.vercel.app").replace(/\/$/, "");
const { call, keyset, upsert } = makeRest(url, key);

// Asked before anything is spent: a price we can't keep is a lookup wasted.
if (save && !dry) for (const t of ["swept_prices", "swept_sales", "swept_gauges", "sweep_runs"]) try { await call(`${t}?select=*&limit=1`); } catch (err) {
  if (!err.missing) stop(err.message);
  if (!auto) stop("Run supabase/migrations/067_swept_prices.sql first. Nothing was looked up.");
  console.log("::warning::The sweep needs supabase/migrations/067_swept_prices.sql. Nothing was looked up."); process.exit(0);
}

const LISTS = "pick your card lists", listed = (set) => GUIDE_SETS.includes(set) || TRIED_SETS.includes(set);
// The sets past Scarlet & Violet start when the month's lookups do. Before that, only by hand.
const full = args.includes("--full") || new Date().toISOString().slice(0, 10) >= FULL_FROM;
/** A set's cards, what we already hold on them, and the searches that cover it. `whole` false is its lists alone. */
async function planFor(set, whole = true) {
  if (!whole || (listed(set) && !FULL_SETS.includes(set))) return { set, rows: [], held: new Map(), guide: new Map(), tracked: [], passes: [{ name: LISTS, searches: guideSearches(set) }] };
  const total = totalOf(set);
  if (!total) stop(`We don't hold how many cards are in ${set} (apps/public/lib/set-totals.js).`);
  const rows = cardsOf(await call(`card_catalog?select=cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game&game=eq.pokemon&expansion=eq.${encodeURIComponent(set)}&order=cardmarket_id&limit=1000`));
  if (!rows.length) stop(`No cards called ${set} in the catalogue.`);
  const held = new Map(), guide = new Map();
  for (const ids of chunks(rows.map((r) => r.cardmarket_id), 150)) {
    for (const r of await call(`sold_cards?select=id,q,pence,uk_pence,uk_used,sales_week,looked_at&id=in.(${ids.join(",")})`)) held.set(Number(r.id), r);
    for (const r of await call(`post_items?select=id,pence&id=in.(${ids.join(",")})`)) guide.set(Number(r.id), r.pence);
  }
  const { passes, tracked } = passesFor(set, rows, { held, guide });
  return { set, total, rows, held, guide, tracked, passes: [...passes, { name: LISTS, searches: ERA.includes(set) ? gaugeSearches(set) : GUIDE_SETS.includes(set) ? guideSearches(set) : [] }] };
}

let spent = 0;
// 40 searches a minute at most, so visitors and the app still get theirs of the 60.
let nextStart = 0, inARow = 0;
const turn = () => { const at = Math.max(Date.now(), nextStart); nextStart = at + (again ? 400 : 1500); return wait(at - Date.now()); };
async function look(s) {
  if (inARow >= 5) return null;
  await turn();
  try {
    const res = await fetch(`${BASE}/api/price`, { method: "POST", headers: auditHeaders(), body: JSON.stringify({ query: s.query, sold: true, soldAfterDays: DEFAULT_SOLD_WINDOW, ukOnly: true }), signal: AbortSignal.timeout(60000) });
    const json = await res.json().catch(() => ({}));
    if (!json.ok) throw new Error(`HTTP ${res.status} ${json.error || ""}`);
    if (json.ukOnly !== true) stop("The site didn't search UK sellers alone. Has that change gone live?");
    inARow = 0; if (!json.cached) spent++;
    if (again && spent > 60) stop("Too many of those searches aren't held any more, so it stopped.");
    return json;
  } catch (err) { inARow++; console.log(`  ✗ ${s.query}: ${err.message}`); return null; }
}

/** Looks up `passes` of one set, prints what came out and keeps it when asked to. */
async function sweep({ set, total, rows, held, guide, tracked }, passes, { most = Infinity, gaps = 0, list = true } = {}) {
  const planned = passes.flatMap((p) => p.searches.map((s) => ({ ...s, pass: p.name }))), searches = planned.slice(0, most);
  // Every sale found goes in one pot, whichever pass found it: the title says whose it is.
  const pot = [], lists = [], answered = new Set(), retry = [], stats = new Map(passes.map((p) => [p.name, { searches: 0, sales: 0, mine: 0, cut: 0, spent: 0, failed: 0 }]));
  const cardOf = new Map(rows.map((r) => { const c = cardFromRow(r); c.q = queryForCard(c); return [r.cardmarket_id, c]; }));
  const take = (s, json) => {
    const isList = s.kind === "list", t = stats.get(s.pass);
    if (isList) lists.push(...json.comps); else pot.push(...json.comps);
    s.cards.forEach((c) => answered.add(`${s.kind}|${c.cardmarket_id}`));
    // What the page held of the thing it was asked for.
    const mine = isList ? json.comps.filter((c) => listKind(c.title) === s.of && (!listed(set) || listIsFor(set, c.title))).length : s.cards.reduce((n, c) => n + (salesOf(cardOf.get(c.cardmarket_id), total, json.comps)[s.kind]?.length || 0), 0);
    t.searches++; t.sales += json.comps.length; t.mine += mine; t.cut += json.hasNextPage ? 1 : 0; t.spent += json.cached ? 0 : 1;
    if (list) console.log(`  ${String(mine).padStart(4)} of ${String(json.comps.length).padStart(3)} UK sales${json.hasNextPage ? ", more to come" : ""}${json.cached ? " (kept)" : ""}  ${s.query}`);
  };
  await pool(searches, 3, async (s) => { const json = await look(s); if (json) take(s, json); else retry.push(s); });
  if (inARow >= 5) stop("The searches are failing, so it stopped.");
  // eBay's search drops about 1 in 10 of these. Once more each.
  for (const s of retry) { const json = await look(s); if (json) take(s, json); else stats.get(s.pass).failed++; }

  const priceAll = () => new Map(rows.map((r) => {
    const card = cardOf.get(r.cardmarket_id);
    return [r.cardmarket_id, Object.fromEntries(Object.entries(salesOf(card, total, pot)).map(([kind, found]) => { const p = priceCard(card, found); return [kind, { pence: p.pence, used: p.pence == null ? 0 : p.used, included: p.rec?.included || [], why: p.excludedComps.map((c) => c.exclusionReason) }]; }))];
  }));
  let prices = priceAll();
  // Only the valuable cards: a cheap one is short because it hardly sells, and its own search finds no more.
  const wanted = rows.filter((r) => !isLow(r) && answered.has(`plain|${r.cardmarket_id}`)), short = () => gapsIn(wanted, { used: new Map([...prices].map(([id, p]) => [id, p.plain?.used || 0])), guide, tracked, least: MIN_UK_SALES });
  const one = short().slice(0, gaps).map((c) => ({ kind: "plain", pass: VALUABLE, cards: [c], query: cardOf.get(c.cardmarket_id).q }));
  await pool(one, 3, async (s) => { const json = await look(s); if (json) take(s, json); });
  if (one.length) prices = priceAll();
  const gauges = listed(set) ? gaugesFrom(lists, set, (t) => listIsFor(set, t)) : gaugesFrom(lists, set);

  const line = (a, ...b) => console.log(`  ${a.padEnd(24)}${b.map((x) => String(x).padStart(12)).join("")}`);
  console.log(`\n${set}`); line("", "searches", "UK sales", "asked for", "page full", "no answer");
  for (const [name, t] of stats) line(name, t.searches, t.sales, `${t.mine} (${Math.round((t.mine / Math.max(1, t.sales)) * 100)}%)`, t.cut, t.failed);
  const KINDS = [["plain", "valuable cards", (r) => !isLow(r)], ["plain", "ordinary copies", isLow], ["reverse", "reverse holos", isLow], ["pokeball", "Poke Ball patterns", isLow], ["masterball", "Master Ball patterns", isLow]];
  console.log(""); line("", "searched", "3+ sales", `${MIN_UK_SALES}+ sales`);
  for (const [kind, name, of] of KINDS) {
    const xs = rows.filter((r) => of(r) && answered.has(`${kind}|${r.cardmarket_id}`)), n = (k) => xs.filter((r) => (prices.get(r.cardmarket_id)[kind]?.used || 0) >= k).length;
    if (xs.length) line(name, xs.length, n(3), `${n(MIN_UK_SALES)} (${Math.round((n(MIN_UK_SALES) / xs.length) * 100)}%)`);
  }
  if (stats.has(LISTS)) console.log(`\n  a rough guide off "pick your card" lists: ${gauges.map((g) => `${g.printing} ${pounds(g.low)} to ${pounds(g.high)} (${g.lists} lists)`).join(" · ") || "too few lists"}`);
  const beside = rows.map((r) => ({ number: r.collector_number, name: r.name, p: prices.get(r.cardmarket_id).plain, kept: held.get(Number(r.cardmarket_id))?.pence })).filter((o) => o.kept && (o.p?.used || 0) >= MIN_UK_SALES).map((o) => ({ ...o, r: o.p.pence / o.kept })).sort((a, b) => a.r - b.r);
  if (beside.length) {
    const near = (x) => beside.filter((o) => Math.abs(o.r - 1) <= x).length;
    console.log(`\n  against the ${beside.length} prices already kept: middle ${beside[beside.length >> 1].r.toFixed(2)}x, ${near(0.1)} within 10%, ${near(0.2)} within 20%`);
    beside.filter((o) => Math.abs(o.r - 1) > 0.2).forEach((o) => console.log(`    ${o.number} ${o.name.padEnd(28)} ${pounds(o.p.pence)} on ${o.p.used}, kept ${pounds(o.kept)}`));
  }
  if (list && rows.length) {
    console.log(`\nevery card: ordinary | reverse | Poke Ball | Master Ball, each a price and how many sales`);
    for (const r of rows) console.log(`  ${r.collector_number} ${r.name.slice(0, 27).padEnd(28)}${["plain", "reverse", "pokeball", "masterball"].map((k) => { const p = prices.get(r.cardmarket_id)[k]; return (p ? `${p.pence == null ? "-" : pounds(p.pence)} (${p.used})` : "").padEnd(16); }).join("")}`);
  }
  // Every list, so somebody can see which ones a guide was made of.
  if (listed(set)) for (const c of [...new Map(lists.map((x) => [x._source?.itemId, x])).values()]) {
    const kind = listKind(c.title), mine = listIsFor(set, c.title);
    console.log(`    ${(mine ? kind || "a mix" : "not this set").padEnd(13)}${pounds((Number(c.itemPricePence) || 0) + (Number(c.postagePence) || 0)).padStart(8)}  ${c.title}`);
  }
  // Against what is kept for every version, when a rule has changed.
  if (again) {
    const was = new Map();
    for (const ids of chunks(rows.map((r) => r.cardmarket_id), 150)) for (const r of await call(`swept_prices?select=card_id,printing,pence,used&card_id=in.(${ids.join(",")})`)) was.set(`${r.printing}|${r.card_id}`, r);
    const why = {}, moves = [];
    for (const r of rows) for (const [kind, p] of Object.entries(prices.get(r.cardmarket_id))) {
      for (const x of p.why) why[x] = (why[x] || 0) + 1;
      const w = was.get(`${kind}|${r.cardmarket_id}`);
      if (w && w.used >= 3 && answered.has(`${kind}|${r.cardmarket_id}`)) moves.push({ r, kind, w, p, x: p.used >= 3 ? p.pence / w.pence : 0 });
    }
    const gone = moves.filter((m) => !m.x), far = moves.filter((m) => m.x && Math.abs(m.x - 1) > 0.1);
    console.log(`\n  against what we kept: ${moves.length} prices on 3+ sales, ${far.length} move over 10%, ${gone.length} drop under 3 sales · left out: ${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")}`);
    [...far].sort((a, b) => Math.abs(b.p.pence - b.w.pence) - Math.abs(a.p.pence - a.w.pence)).slice(0, 8).concat(gone).forEach((m) => console.log(`    ${m.r.collector_number} ${m.r.name} ${m.kind}: ${pounds(m.w.pence)} (${m.w.used}) to ${m.p.pence == null ? "no price" : pounds(m.p.pence)} (${m.p.used})`));
  }
  if (save) await keep({ set, held, prices, seen: new Set(pot.map((c) => String(c._source?.itemId ?? ""))), answered, gauges, stats, whole: searches.length === planned.length });
}

async function keep({ set, held, prices, seen, answered, gauges, stats, whole }) {
  const now = new Date().toISOString(), sales = new Map(), found = new Map();
  for (const [id, by] of prices) for (const [printing, p] of Object.entries(by)) {
    for (const c of p.included) {
      const item = String(c._source?.itemId ?? ""), day = String(c._source?.endedAt || "").slice(0, 10);
      if (/^\d+$/.test(item) && /^\d{4}-\d\d-\d\d$/.test(day) && c.totalPence > 0) sales.set([id, printing, item, day].join(), { card_id: id, printing, item_id: item, sold_on: day, pence: Math.round(c.totalPence) });
    }
    // A stray sale from a search for something else is kept as a sale, never as that card's price.
    if (p.pence > 0 && p.used > 0 && answered.has(`${printing}|${id}`)) found.set(`${printing}|${id}`, { card_id: id, printing, pence: p.pence, used: p.used, looked_at: now });
  }
  for (const part of chunks([...sales.values()], 500)) await upsert("swept_sales", part, "card_id,printing,item_id,sold_on");
  const on = [...found.values()].filter((f) => f.printing === "plain").map((f) => handOn(held.get(Number(f.card_id)), f, set)).filter(Boolean), ids = new Set(on.map((r) => r.id));
  for (const part of chunks(on, 200)) await upsert("sold_cards", part, "id");
  for (const part of chunks([...sales.values()].filter((x) => x.printing === "plain" && ids.has(Number(x.card_id))).map((x) => ({ card_id: x.card_id, item_id: x.item_id, sold_on: x.sold_on, pence: x.pence, uk: true })), 500)) await upsert("sold_sales", part, "card_id,item_id,sold_on");
  // A sale kept earlier that this look saw and refused is taken out, and so is a price it made.
  const mark = (r) => [Number(r.card_id), r.printing, r.item_id, r.sold_on].join();
  let gone = 0;
  for (const ids of chunks([...prices.keys()], 8)) {
    const old = await call(`swept_sales?select=card_id,printing,item_id,sold_on&card_id=in.(${ids.join(",")})&limit=1000`);
    const refused = old.filter((r) => seen.has(r.item_id) && !sales.has(mark(r)));
    for (const [k, rs] of Map.groupBy(refused, (r) => `${r.card_id}|${r.printing}`)) {
      const [id, printing] = k.split("|");
      for (const part of chunks(rs, 50)) await call(`swept_sales?card_id=eq.${id}&printing=eq.${printing}&item_id=in.(${part.map((r) => r.item_id).join(",")})`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
      gone += rs.length;
    }
  }
  // Too few this time: earlier sweeps' sales count as well, back to the same 90 days.
  const since = new Date(Date.now() - DEFAULT_SOLD_WINDOW * 86400000).toISOString().slice(0, 10), thin = [...answered].filter((k) => (found.get(k)?.used || 0) < MIN_UK_SALES);
  for (const ids of chunks([...new Set(thin.map((k) => Number(k.split("|")[1])))], 15)) {
    const kept = Map.groupBy(await call(`swept_sales?select=card_id,printing,pence&sold_on=gte.${since}&card_id=in.(${ids.join(",")})&limit=1000`), (r) => `${r.printing}|${r.card_id}`);
    for (const k of thin.filter((x) => ids.includes(Number(x.split("|")[1])))) {
      const more = fromKept((kept.get(k) || []).map((r) => r.pence)), [printing, id] = k.split("|");
      if (more && more.used > (found.get(k)?.used || 0)) found.set(k, { card_id: Number(id), printing, ...more, looked_at: now });
    }
  }
  for (const part of chunks([...found.values()], 500)) await upsert("swept_prices", part, "card_id,printing");
  // Looked up, and nothing left to say: an old price must not outlive the sales behind it.
  const none = Map.groupBy([...answered].filter((k) => !k.startsWith("list|") && !found.has(k)).map((k) => k.split("|")), ([printing]) => printing);
  for (const [printing, ks] of none) for (const part of chunks(ks.map(([, id]) => id), 100)) await call(`swept_prices?printing=eq.${printing}&card_id=in.(${part.join(",")})`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  if (gauges.length) await upsert("swept_gauges", gauges.map((g) => ({ set_name: set, printing: g.printing, low_pence: g.low, high_pence: g.high, lists: g.lists, looked_at: now })), "set_name,printing");
  // Every list read and still too few: an old guide must not outlive them.
  if (whole && stats.has(LISTS) && !stats.get(LISTS).failed) {
    const left = gauges.map((g) => g.printing);
    await call(`swept_gauges?set_name=eq.${encodeURIComponent(set)}${left.length ? `&printing=not.in.(${left.join(",")})` : ""}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  }
  // Said to be done only when all of it was: half a set would wait a month for the rest.
  if (whole) await call("sweep_runs", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify([...stats].map(([pass, t]) => ({ set_name: set, pass, lookups: t.spent, failed: t.failed }))) });
  console.log(`\n  kept ${found.size} prices, ${sales.size} sales and ${gauges.length} guides, and passed ${on.length} prices on to the cards' own rows${gone ? `, and took out ${gone} sales it now refuses` : ""}`);
}

const showPlan = (p, passes) => {
  console.log(`${p.set}: ${p.rows.length} cards, ${p.rows.filter(isLow).length} of them commons, uncommons and rares`);
  for (const x of passes) console.log(`  ${x.name.padEnd(24)}${String(x.searches.length).padStart(3)} searches`);
  if (p.tracked.length) console.log(`  left to the daily tracker, which has them this week: ${p.tracked.map((c) => `${c.name} ${c.collector_number}`).join(", ")}`);
};

if (!auto) {
  const p = await planFor(argOf("--set") || "Prismatic Evolutions"), n = p.passes.reduce((x, y) => x + y.searches.length, 0);
  showPlan(p, p.passes);
  console.log(`${n} searches${limit < n ? `, doing ${limit}` : ""}, then up to ${gaps} one at a time`);
  if (dry) { p.passes.flatMap((x) => x.searches).slice(0, limit).forEach((s) => console.log(`  ${s.query}`)); console.log("dry run: nothing looked up."); process.exit(0); }
  const left = await lookups(BASE);
  if (Number.isFinite(left?.usage?.left) && left.usage.left < Math.min(n, limit) + gaps + KEEP_FREE) stop(`Only ${left.usage.left} lookups left this month, so this waits.`);
  await sweep(p, p.passes, { most: limit, gaps });
} else {
  const plans = [];
  for (const set of guides ? GUIDE_SETS : [...ERA, ...(full ? FULL_SETS : GUIDE_SETS)]) plans.push(await planFor(set, !guides && (full || ERA.includes(set))));
  // Monthly is the slowest anything is due, so older runs say nothing.
  const runs = await keyset("sweep_runs", "id,set_name,pass,lookups,failed,done_at", `done_at=gte.${new Date(Date.now() - 60 * 86400000).toISOString()}`, "id").catch((err) => { if (err.missing && dry) return []; throw err; });
  const today = new Date().toISOString().slice(0, 10), used = runs.filter((r) => r.done_at.slice(0, 10) === today).reduce((n, r) => n + r.lookups, 0);
  // Its share of the day's, however small the month has made it, less what an earlier run today used.
  const usage = (await lookups(BASE))?.usage || null, allowed = ours(usage, DAILY_LIMIT);
  // And never past the day's, when the tracker or the daily posts went first.
  const looked = new Map((await call(`sold_cards?select=id,looked_at,tried_at&or=(looked_at.gte.${today},tried_at.gte.${today})&limit=1000`)).map((r) => [r.id, r]));
  let budget = Math.max(0, Math.min(Math.floor(allowed * (full ? FULL_SHARE : 0.5)), leftToday(looked, allowed)) - used);
  if (room) {
    if (!Number.isFinite(usage?.left)) stop("Can't read how many lookups are left, so it can't go past the day's.");
    budget = Math.max(budget, Math.min(room, usage.left - HELD_A_DAY * daysLeft(usage) - KEEP_FREE));
  }
  const todo = plans.flatMap((p) => p.passes.map((x) => ({ set: p.set, pass: x.name, searches: x.searches.length })));
  const { picked, due } = again
    ? ((held) => ({ picked: held, due: held.length }))(todo.filter((t) => runs.some((r) => r.set_name === t.set && r.pass === t.pass && Date.now() - Date.parse(r.done_at) < 20 * 3600000)))
    : dueSweeps(todo, runs, budget);
  console.log(`${todo.length} passes over ${plans.length} sets, ${todo.reduce((n, t) => n + t.searches, 0)} searches in all · ${due} due · room for ${budget} lookups today · doing ${picked.length}, ${picked.reduce((n, t) => n + t.searches, 0)} searches`);
  for (const t of picked) console.log(`  ${t.set}: ${t.pass} (${t.searches})`);
  if (dry) { console.log("dry run: nothing looked up."); process.exit(0); }
  for (const p of plans) {
    const mine = p.passes.filter((x) => picked.some((t) => t.set === p.set && t.pass === x.name));
    if (mine.length) await sweep(p, mine, { list: false });
  }
  // Off the searches we hold, whichever morning each was looked up, so it spends nothing.
  if (picked.some((t) => GUIDE_SETS.includes(t.set))) {
    const asked = new Map(GUIDE_SETS.flatMap((set) => guideSearches(set).map((s) => [cacheKeyFor(s.query, true, DEFAULT_SOLD_WINDOW, UK_SELLERS), set]))), bySet = new Map(), since = new Date(Date.now() - 45 * 86400000).toISOString();
    for (const ks of chunks([...asked.keys()], 20)) for (const r of await call(`soldcomps_cache?select=cache_key,payload&cache_key=in.(${ks.join(",")})&fetched_at=gte.${since}`)) {
      const set = asked.get(r.cache_key);
      bySet.set(set, [...(bySet.get(set) || []), ...(r.payload?.comps || [])]);
    }
    const more = eraGuides(bySet);
    if (save && more.length) await upsert("swept_gauges", more.map((g) => ({ set_name: g.set, printing: g.printing, low_pence: g.low, high_pence: g.high, lists: g.lists, looked_at: new Date().toISOString() })), "set_name,printing");
    console.log(`\n${more.length} guides off the whole era, for sets with too few lists of their own (${bySet.size} sets read)`);
    for (const g of more) console.log(`  ${g.set}: ${g.printing} ${pounds(g.low)} to ${pounds(g.high)} (${g.lists} lists)`);
  }
}
console.log(`\n${spent} lookups spent`);
