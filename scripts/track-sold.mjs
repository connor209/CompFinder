/**
 * Looks up eBay sold prices for the most valuable cards in every set and keeps
 * them, so there is a history of real sales to build on (migration 054).
 *
 *   node scripts/track-sold.mjs --dry-run      # who is due today; spends nothing
 *   node scripts/track-sold.mjs                # look them up and keep them
 *   node scripts/track-sold.mjs --limit 20     # a smaller day
 *   node scripts/track-sold.mjs --extra 1000   # on top of the day's, for one-off builds only
 *   node scripts/track-sold.mjs --extra 1000 --whole-sets   # the same, finishing a set at a time
 *   node scripts/track-sold.mjs --social       # tonight's set for the daily posts, out of the day's 260
 *
 * Top 20 cards of each set at £5 and over: about 3,850. The 100 that sell
 * fastest are looked up daily and the rest as they fit, 260 a day, because the
 * plan is 10,000 requests a month and visitors, the Studio and the app need
 * the rest. Price builds, made in the Studio, come before that top 20. A look returns 90 days of dated sales, so a weekly card still gets
 * its daily history.
 *
 * Goes through /api/price like the warmer, so every look also refreshes the
 * card's page, and a card somebody already searched today costs nothing.
 */
import { cardFromRow, queryForCard } from "../apps/public/lib/card-query.js";
import { DEFAULT_SOLD_WINDOW } from "../apps/public/lib/windows.js";
import { auditHeaders } from "./lib/audit-headers.mjs";
import { makeRest, chunks, pool } from "./lib/rest.mjs";
import { atMost, ours } from "../apps/public/lib/budget.js";
import { lookups } from "./lib/usage.mjs";
import { londonDay, tonight } from "../tools/social/pick.mjs";
import { BUSY, DAILY_LIMIT, catchUp, dueCards, leftToday, readLook, trackedCards, wholeSets } from "./lib/track-sold.mjs";

const args = process.argv.slice(2), dry = args.includes("--dry-run");
const argOf = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const asked = argOf("--limit") == null ? DAILY_LIMIT : Number(argOf("--limit"));
if (!Number.isInteger(asked) || asked < 1) { console.error("--limit wants a whole number."); process.exit(1); }
const limit = Math.min(asked, DAILY_LIMIT);
// Past the daily ceiling, and only ever because somebody typed the number.
let extra = Number(argOf("--extra") || 0);
if (!Number.isInteger(extra) || extra < 0 || extra > 4000) { console.error("--extra wants a whole number up to 4000."); process.exit(1); }
const whole = args.includes("--whole-sets");
if (whole && !extra) { console.error("--whole-sets goes with --extra."); process.exit(1); }
// For the daily posts: a Top 5 needs its whole set looked up the same night. Not
// extra spending: the morning run gets what this leaves of the day's 260.
const social = args.includes("--social");
if (social && extra) { console.error("--social is part of the day's allowance, so it doesn't go with --extra."); process.exit(1); }
const BASE = (process.env.PUBLIC_SITE_URL || argOf("--url") || "https://comp-finder-public.vercel.app").replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const { call, keyset, upsert, remove } = makeRest(url, key);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Asked before anything is spent: a look we can't keep is a request wasted.
let state = new Map();
try {
  await call("sold_sales?select=card_id&limit=1");
  state = new Map((await keyset("sold_cards", "id,looked_at,sales_week", "", "id")).map((r) => [Number(r.id), r]));
} catch (err) {
  if (!err.missing) throw err;
  console.log("::warning::sold_cards doesn't exist yet: run supabase/migrations/054_sold_tracker.sql in Supabase. Nothing was looked up.");
  if (!dry) process.exit(0);
}

// Builds come from the Studio (migration 055). Without it, the dearest of every set.
let builds = [];
try {
  builds = await call("sold_builds?select=*&order=created_at.asc");
  state = new Map((await keyset("sold_cards", "id,looked_at,tried_at,sales_week", "", "id")).map((r) => [Number(r.id), r]));
} catch (err) {
  if (!err.missing && !/42703/.test(err.message)) throw err;
  builds = null;
  console.log("No price builds yet: they need supabase/migrations/055_sold_builds.sql.");
}

const items = (await keyset("post_items", "id,q,set_slug,set_name,released,pence", "kind=eq.card&lang=eq.en&pence=gte.100&q=not.is.null", "id")).map((r) => ({ ...r, id: Number(r.id) }));
const cards = trackedCards(items, builds || []);
const history = !social ? [] : await call("social_days?select=day,payload&order=day.desc&limit=120").catch((err) => { if (!err.missing) throw err; return []; });
const forPosts = social && tonight(items, history, state, londonDay(Date.now()), Date.now());
if (social) console.log(`for today's posts: ${forPosts.sets.map((s) => s.name).join(", then ") || "no set to do"}`);
// Visitors come first, so the day's 260 shrinks when the month is running short.
const left = (await lookups(BASE))?.usage || null, wantedExtra = extra;
// What the sweep (scripts/sweep-set.mjs) already used of today comes off first, so the two never pass the 260 together.
const sweptToday = extra ? 0 : (await call(`sweep_runs?select=lookups&done_at=gte.${new Date().toISOString().slice(0, 10)}`).catch((err) => { if (!err.missing) throw err; return []; })).reduce((n, r) => n + r.lookups, 0);
if (sweptToday) console.log(`the sweep has used ${sweptToday} of today's lookups`);
const allowed = extra ? DAILY_LIMIT : Math.max(0, (social ? atMost(left, DAILY_LIMIT) : ours(left, DAILY_LIMIT)) - sweptToday);
if (extra) extra = atMost(left, extra);
if (left) console.log(`${left.left} of ${left.limit} lookups left until ${left.resetAt.slice(0, 10)}${wantedExtra ? (extra < wantedExtra ? ` · only ${extra} of the ${wantedExtra} asked for would fit` : "") : allowed < DAILY_LIMIT ? ` · today is cut to ${allowed} to leave room for visitors` : ""}`);
if (wantedExtra && !extra) { console.log("::warning::No lookups to spare for this."); process.exit(0); }
// The fastest sellers every day, but never most of a short day: the sweep leaves about 60.
const room = Math.min(limit, leftToday(state, allowed)), FAST_SHARE = 0.4;
const plan = social ? { today: forPosts.today.slice(0, Math.min(limit, leftToday(state, allowed))), due: forPosts.today.length, fast: 0, forBuilds: 0 } : extra ? (whole ? wholeSets : catchUp)(cards, state, { builds: builds || [], limit: extra }) : dueCards(cards, state, { builds: builds || [], limit: room, busy: Math.min(BUSY, Math.floor(room * FAST_SHARE)) });
const { today, due, fast, forBuilds } = plan;
console.log(`${cards.length} cards tracked from ${new Set(cards.map((c) => c.set_slug)).size} sets · ${fast} of them daily · ${due} due · looking up ${today.length}, ${forBuilds} of them for ${builds?.length || 0} build${builds?.length === 1 ? "" : "s"}`);
if (whole) {
  console.log(`${plan.already.length} of ${plan.all} sets already finished · this finishes ${plan.sets.length} more`);
  plan.sets.forEach((s) => console.log(`  ${s.slug.padEnd(44)} ${String(s.left.length).padStart(3)} of ${s.cards} to look up`));
}
if (whole && dry) {
  const about = new Map(items.map((c) => [c.set_slug, c]));
  console.log("finished so far, oldest first:");
  plan.already.map((s) => ({ ...s, ...about.get(s.slug), cards: s.cards })).sort((a, b) => ((a.released || "") < (b.released || "") ? -1 : 1)).forEach((s) => console.log(`  done | ${s.released || "no date"} | ${s.set_name} | ${s.cards}`));
}
if (dry) {
  today.slice(0, 15).forEach((c) => console.log(`  £${(c.pence / 100).toFixed(2).padStart(8)}  ${c.q}`));
  // What a full pass of the newest sets would cost, at one request a card.
  const FROM = "2023-03-31", STEPS = [0, 200, 500, 1000, 2000];
  const every = (await keyset("post_items", "id,set_name,released,pence", `kind=eq.card&lang=eq.en&released=gte.${FROM}&q=not.is.null`, "id"));
  const sets = [...Map.groupBy(every, (c) => c.set_name)].sort((a, b) => (a[1][0].released < b[1][0].released ? -1 : 1));
  const row = (name, xs) => `  ${name.padEnd(32)}${STEPS.map((p) => String(xs.filter((c) => c.pence >= p).length).padStart(8)).join("")}`;
  console.log(`\n  ${"cards by set, Scarlet & Violet on".padEnd(32)}${["priced", "£2+", "£5+", "£10+", "£20+"].map((h) => h.padStart(8)).join("")}`);
  sets.forEach(([name, xs]) => console.log(row(name, xs)));
  console.log(row("all", every));
  console.log("dry run: nothing looked up, nothing saved."); process.exit(0);
}
if (!today.length) process.exit(0);

// The catalogue's own rows, so the search and the price are the card page's.
const rows = [];
for (const ids of chunks(today.map((c) => c.id), 150)) rows.push(...await call(`card_catalog?select=cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game&cardmarket_id=in.(${ids.join(",")})`));
const byId = new Map(rows.map((r) => [Number(r.cardmarket_id), cardFromRow(r)]));

const ask = async (query) => {
  const res = await fetch(`${BASE}/api/price`, { method: "POST", headers: auditHeaders(), body: JSON.stringify({ query, sold: true, soldAfterDays: DEFAULT_SOLD_WINDOW, daily: true }), signal: AbortSignal.timeout(60000) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.ok) throw new Error(`HTTP ${res.status} ${json.error || ""}`.trim());
  return json;
};

const missed = [];
let done = 0, free = 0, kept = 0, blank = 0, failed = 0, inARow = 0, stopped = false;
// SoldComps allows 60 a minute over the whole key. A catch-up keeps five going
// but starts at most 40 a minute, so visitors and the app still get theirs. The
// morning run is in no hurry.
const LANES = extra ? 5 : 1, GAP_MS = 1500, GIVE_UP = 4 + LANES;
let nextStart = 0;
const turn = () => { const at = Math.max(Date.now(), nextStart); nextStart = at + GAP_MS; return wait(at - Date.now()); };
await pool(today, LANES, async (c) => {
  if (stopped) return;
  const card = byId.get(c.id);
  if (!card) { console.log(`  not in the catalogue, skipped: ${c.q}`); return; }
  let json;
  await turn();
  if (stopped) return;
  try { json = await ask(queryForCard(card)); inARow = 0; }
  catch (err) {
    failed++; inARow++;
    console.log(`  ✗ ${c.q}: ${err.message}`);
    // Out of requests, or the site is down. Either way the next one fails too.
    if (inARow >= GIVE_UP) { stopped = true; return; }
    // Only once the next one has worked do we know it was the card and not the site.
    missed.push({ id: card.id, q: queryForCard(card), tried_at: new Date().toISOString() });
    await wait(5000);
    return;
  }
  const look = readLook(card, json, new Date(json.fetchedAt || Date.now()));
  await upsert("sold_cards", [look.row], "id");
  if (look.sales.length) await upsert("sold_sales", look.sales, "card_id,item_id,sold_on");
  if (look.dropped.length) await remove("sold_sales", `card_id=eq.${card.id}&item_id=in.(${look.dropped.join(",")})`);
  done++; kept += look.sales.length;
  if (json.cached) free++;
  if (look.row.pence == null) blank++;
  if (extra && done % 100 === 0) console.log(`  ${done} done, ${failed} failed`);
});
if (builds && !stopped && missed.length) for (const m of missed) await upsert("sold_cards", [m], "id");
console.log(`looked up ${done} · ${free} already on hand, so free · ${kept} sales kept · ${blank} with too few sales for a price · ${failed} failed`);
if (stopped) console.log(`::error::Stopped after ${GIVE_UP} failures in a row. If they say 429, this month's SoldComps requests may be used up.`);
if (stopped || failed > Math.max(3, today.length * 0.1)) process.exitCode = 1;
