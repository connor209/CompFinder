/**
 * The morning message in Telegram: orders to pack, yesterday's sales, new
 * cards, the week's moves, and anything that didn't run overnight.
 *
 *   node scripts/morning.mjs           # from 7am in London, once a day
 *   node scripts/morning.mjs --now     # now, even if today's has gone
 *   node scripts/morning.mjs --print   # print it, send nothing
 *
 * .github/workflows/morning.yml runs it. Needs migration 061.
 */
import { createHash, randomBytes } from "node:crypto";
import { addDays, londonDay, londonTime } from "../tools/social/pick.mjs";
import { makeTelegram } from "../tools/social/telegram.mjs";
import { FEE_PCT, JOBS, lastDue, message, problems, salesTotals } from "./lib/morning.mjs";
import { ours } from "../apps/public/lib/budget.js";
import { DAILY_LIMIT } from "../apps/public/lib/studio/builds.js";
import { chunks, makeRest } from "./lib/rest.mjs";
import { lookups as readLookups } from "./lib/usage.mjs";

const E = process.env, print = process.argv.includes("--print"), asked = print || process.argv.includes("--now");
const { call, upsert, remove } = makeRest(E.NEXT_PUBLIC_SUPABASE_URL, E.SUPABASE_SERVICE_ROLE_KEY);
const now = Date.now(), today = londonDay(now), seven = londonTime(today, "07:00"), late = !asked && now > seven + 60 * 60000;
if (!asked && now < seven) { console.log("Not 7 in London yet. The next start sends it."); process.exit(0); }

// Money only goes to one person's chat. A group's ID starts with a minus.
const mine = E.TELEGRAM_PRIVATE_CHAT_ID, chat = mine || E.TELEGRAM_CHAT_ID || "", showMoney = !!mine || !chat.startsWith("-");
const tg = makeTelegram(E.TELEGRAM_BOT_TOKEN, chat);
if (!print && !tg?.ready) { console.log("::notice::Telegram isn't connected yet."); process.exit(0); }

if (!asked) {
  // Two starts can't both save this row, so only one message goes.
  try { await call("job_reports", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ job: "morning", day: today, ok: true }) }); }
  catch (err) {
    if (err.status === 409) { console.log("Today's has already gone."); process.exit(0); }
    if (!err.missing) throw err;
    console.log("::warning::Run supabase/migrations/061_job_reports.sql in Supabase first."); process.exit(0);
  }
}

const unread = [];
const part = async (name, read) => { try { return await read(); } catch (err) { console.log(`::warning::${name}: ${err.message}`); unread.push(name); return null; } };
const newest = (table, col, filter = "") => call(`${table}?select=${col}&order=${col}.desc&limit=1${filter}`).then((r) => r.map((x) => x[col]));
const inList = (xs) => encodeURIComponent(`(${xs.map((x) => `"${String(x).replace(/["\\]/g, "")}"`).join(",")})`);

// Anyone can sign up to the app and connect eBay. Their sales must never land here.
const user = await part("which eBay account is ours (set MORNING_EBAY_USER in GitHub)", async () => {
  const all = await call("ebay_accounts?select=user_id,ebay_username"), named = E.MORNING_EBAY_USER?.trim().toLowerCase();
  const ours = named ? all.filter((a) => a.ebay_username?.toLowerCase() === named) : all;
  if (ours.length !== 1) throw new Error(`${ours.length} eBay accounts match. Set the repository variable MORNING_EBAY_USER to our eBay username.`);
  return ours[0].user_id;
});

const reports = await part("the job reports", async () => {
  const rows = await call(`job_reports?select=job,day,ok,note,detail,at&day=gte.${addDays(today, -7)}&order=at.desc`);
  return (job) => rows.find((r) => r.job === job);
});
const sync = reports?.("ebay-sync"), lab = reports?.("lab-check");

const orders = user && await part("orders to pack", async () => {
  const url = sync?.detail?.url;
  if (!/^https:\/\/[\w.-]+$/.test(url || "")) throw new Error("the app hasn't said where it is yet. It does after each night's sync.");
  const key = randomBytes(32).toString("hex");
  await upsert("job_reports", [{ job: "orders-key", day: today, ok: true, detail: { hash: createHash("sha256").update(key).digest("hex"), user }, at: new Date().toISOString() }], "job,day");
  const res = await fetch(`${url}/api/orders-waiting`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, redirect: "error", signal: AbortSignal.timeout(65000) });
  const j = await res.json().catch(() => null);
  if (!j?.ok) throw new Error(j?.error || `HTTP ${res.status}`);
  return j;
});

const sales = user && await part("yesterday's sales", async () => {
  const from = new Date(londonTime(addDays(today, -1), "00:00")).toISOString(), to = new Date(londonTime(today, "00:00")).toISOString();
  const rows = await call(`ebay_sales?select=line_item_id,ebay_item_id,quantity,sold_pence&user_id=eq.${user}&sold_date=gte.${from}&sold_date=lt.${to}&order=line_item_id.asc&limit=1000`);
  const items = [...new Set(rows.map((r) => r.ebay_item_id).filter(Boolean))], units = rows.flatMap((r) => Array.from({ length: Math.max(1, Number(r.quantity) || 1) }, (_, i) => `${r.line_item_id}#${i + 1}`));
  const listingCosts = [], cards = [];
  for (const c of chunks(items, 100)) listingCosts.push(...await call(`listing_costs?select=ebay_item_id,cost_pence&user_id=eq.${user}&ebay_item_id=in.${inList(c)}`));
  for (const c of chunks(units, 100)) cards.push(...await call(`stack_cards?select=reserved_line,cost_pence&user_id=eq.${user}&reserved_line=in.${inList(c)}`));
  const [profile] = await call(`profiles?select=settings&id=eq.${user}`), fee = Number(profile?.settings?.accounts?.feePct ?? FEE_PCT);
  return salesTotals(rows, { listingCosts, cards, feePct: Number.isFinite(fee) ? fee : FEE_PCT });
});

const market = await part("the market pages", async () => (await call("market_snapshots?select=built_at,asOf:payload->>asOf,boards:payload->boards&order=as_of.desc&limit=1"))[0]);
const sources = await part("the Cardmarket prices", () => call("cm_price_sources?select=game,last_run_at,last_error&enabled=eq.true"));
// A job is only judged on what we could read: silence isn't proof it didn't run.
const times = {};
if (reports) Object.assign(times, { sync: sync ? [sync.at] : [], lab: lab ? [lab.at] : [] });
// Pokémon alone: the other games finishing used to hide that it hadn't.
if (sources) times.prices = sources.filter((s) => s.game === "pokemon").map((s) => s.last_run_at).filter(Boolean);
if (market !== null) times.market = market ? [market.built_at] : [];
const posts = await part("today's posts", () => call(`social_posts?select=slot&day=eq.${today}&limit=1`));
// Made at 02:00, so before that has finished there is nothing to say.
if (posts && londonDay(lastDue(JOBS.posts, now)) === today) times.posts = posts.length ? [new Date(now).toISOString()] : [];
const looks = await part("the sold tracker", async () => {
  // The newest look is often the daily posts', so ask inside the tracker's own hours.
  const due = lastDue(JOBS.tracker, now);
  return newest("sold_cards", "looked_at", `&looked_at=gte.${new Date(due).toISOString()}&looked_at=lte.${new Date(due + JOBS.tracker.within * 3600000).toISOString()}`);
});
const lookups = await readLookups(E.PUBLIC_SITE_URL || "https://comp-finder-public.vercel.app");
// Paused to leave room for visitors isn't the same as didn't run, and the message says it is paused.
if (looks && (!lookups?.usage || ours(lookups.usage, DAILY_LIMIT, now) > 0)) times.tracker = looks;
// Quiet until migration 065 has been run.
const pages = await part("how many pages were opened", () => call(`page_counts?select=day,kind,key,opens&day=gte.${addDays(today, -8)}&day=lt.${today}&limit=1000`).catch((err) => { if (err.missing) return null; throw err; }));
const timer = await part("the timer", () => call("rpc/job_timer_health", { method: "POST", rows: true, body: "{}" }));

const cat = reports?.("catalogue");
const text = message({
  now, orders, sales, showMoney, market, pages, lookups, unread, late,
  catalogue: cat?.day === today ? cat.detail : null,
  wrong: problems({ now, times, reports: { sync: sync?.day === today ? sync : null, lab: lab?.day === today ? lab : null }, user, priceErrors: (sources || []).filter((s) => s.last_error), priceGames: sources || [], timer })
});
if (print) { console.log(text); process.exit(0); }
try { await tg.say(text); }
catch (err) {
  // So the next start tries again.
  if (!asked) await remove("job_reports", `job=eq.morning&day=eq.${today}`).catch(() => {});
  throw err;
}
await remove("job_reports", `day=lt.${addDays(today, -60)}`).catch(() => {});
console.log("Sent.");
