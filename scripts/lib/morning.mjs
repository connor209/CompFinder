/** What the morning message says. No network and no clock, so check-morning.mjs can pin it. */
import { money, pctText } from "../../apps/public/lib/market/format.js";
import { HELD_A_DAY, ours } from "../../apps/public/lib/budget.js";
import { WORDS } from "../../apps/public/lib/page-counts.js";
import { DAILY_LIMIT } from "../../apps/public/lib/studio/builds.js";
import { costIndex, saleCost } from "../../apps/app/lib/card-costs.js";
import { addDays, londonDay } from "../../tools/social/pick.mjs";

const MIN = 60000, DAY = 86400000;
export const FEE_PCT = 12.8; // the Sales screen's own starting figure
const n = (count, one, many = `${one}s`) => `${count.toLocaleString("en-GB")} ${count === 1 ? one : many}`;
const pounds = (p) => `${p < 0 ? "-" : ""}£${(Math.abs(p) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * When each job starts (UTC) and how long to give it. `grace` covers Vercel,
 * which may start one up to an hour late. A job still inside it is judged on
 * the day before. The daily posts look up prices in the tracker's table too, so
 * the tracker's looks only count within `within` hours of its own start.
 */
export const JOBS = {
  sync: { name: "The eBay sync", due: "03:00", grace: 90 },
  lab: { name: "The lab's sale check", due: "03:45", grace: 90 },
  prices: { name: "The Pokémon Cardmarket prices", due: "04:30", grace: 85 },
  posts: { name: "Today's posts", due: "02:00", grace: 90 },
  market: { name: "The market pages", due: "05:20", grace: 35 },
  tracker: { name: "The eBay sold tracker", due: "06:40", grace: 120, within: 16 }
};

/** The last start this job should have finished from. */
export function lastDue(job, now) {
  let at = Date.parse(`${new Date(now).toISOString().slice(0, 10)}T${job.due}:00Z`);
  while (at + job.grace * MIN > now) at -= DAY;
  return at;
}
export function ran(job, times, now) {
  const due = lastDue(job, now);
  return times.some((t) => { const at = Date.parse(t); return at >= due - 5 * MIN && (!job.within || at <= due + job.within * 60 * MIN); });
}

const STEP = { listings: "listings", stacks: "adding cards to stacks", sales: "sales" };

/** Everything that went wrong overnight, in words. `times` is { job: [when it last finished] }. */
export function problems({ now, times, reports = {}, user, priceErrors = [], priceGames = [], timer = null }) {
  const out = [];
  for (const [key, job] of Object.entries(JOBS)) if (times[key] && !ran(job, times[key], now)) out.push(`${job.name} didn't run or didn't finish.`);
  const { sync, lab } = reports;
  for (const f of sync?.detail?.failures || []) if (f.user === user) out.push(`eBay sync, ${STEP[f.step] || f.step}: ${f.error}`);
  if ((sync?.detail?.incomplete || []).some((i) => i.user === user)) out.push("eBay only gave us part of the listings, so ended ones weren't cleared.");
  if (lab?.note) out.push(`Lab sale check: ${lab.note}`);
  for (const r of lab?.detail?.results || []) if (r.userId === user) {
    if (!r.ok) out.push(`Lab sale check: ${r.error || "it failed"}`);
    const over = Array.isArray(r.oversold) ? r.oversold.length : Number(r.oversold) || 0;
    if (over) out.push(`${n(over, "lab sale")} with no copy left to send. Look at these first.`);
  }
  for (const p of priceErrors) out.push(`Cardmarket prices, ${p.game}: ${p.last_error}`);
  // The last run of the night may still be going at 7, so a game gets two days.
  const stuck = priceGames.filter((s) => s.game !== "pokemon" && !s.last_error && s.last_run_at && now - Date.parse(s.last_run_at) > 2 * DAY);
  if (stuck.length) out.push(`Cardmarket prices have stopped for ${stuck.map((s) => `${s.game} (last saved ${new Date(s.last_run_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })})`).join(", ")}.`);
  if (timer) {
    const ends = /^\d{4}-\d\d-\d\d/.exec(timer.expires || "")?.[0], left = ends ? Math.floor((Date.parse(ends) - now) / DAY) : null;
    if (timer.key === false) out.push("The timer has no GitHub key, so jobs start hours late.");
    else if (timer.status && (timer.status < 200 || timer.status > 299)) out.push(`GitHub is turning the timer away (${timer.status}), so jobs start hours late. Its key has probably run out.`);
    else if (left != null && left <= 14) out.push(`The timer's GitHub key runs out ${left <= 0 ? "today" : `in ${n(left, "day")}`}. Make a new one before then.`);
  }
  return out;
}

/** Yesterday's eBay sales. Profit only over sales whose cost we know, as on the Sales screen. */
export function salesTotals(sales, { listingCosts, cards, feePct = FEE_PCT }) {
  const index = costIndex({ listingCosts, cards }), t = { sales: sales.length, cards: 0, revenue: 0, profit: 0, costed: 0 };
  for (const s of sales) {
    t.cards += Math.max(1, Number(s.quantity) || 1);
    if (s.sold_pence == null) continue;
    t.revenue += s.sold_pence;
    const cost = saleCost(s, index).pence;
    if (cost != null) { t.costed++; t.profit += s.sold_pence - Math.round(s.sold_pence * feePct / 100) - cost; }
  }
  return t;
}

const move = (r) => `${pctText(r.pct)}  ${[r.name, r.number].filter(Boolean).join(" ")}, ${r.set}: ${money(r.wasPence)} to ${money(r.pence)}`;

/** How the month's price lookups are going. `l` is /api/usage's answer. */
export function lookupsLine(l, now) {
  if (!l?.usage) return null;
  const { left, limit, resetAt } = l.usage, cut = ours(l.usage, DAILY_LIMIT, now), day = new Date(resetAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  return [`🔎 Price lookups: ${left.toLocaleString("en-GB")} left of ${limit.toLocaleString("en-GB")}, until ${day}`, l.visitors && `Visitors used ${l.visitors.yesterday.toLocaleString("en-GB")} yesterday`,
    cut < DAILY_LIMIT && (cut ? `Ours are cut to ${cut} a day to leave room for visitors.` : `Ours are paused to keep ${HELD_A_DAY} a day for visitors.`)].filter(Boolean);
}

/** How many pages were opened yesterday. `rows` is page_counts for the last eight days, null until migration 065. */
export function pagesLine(rows, now) {
  if (!rows?.length) return null;
  const day = addDays(londonDay(now), -1), on = (d) => rows.filter((r) => r.day === d), sum = (rs) => rs.reduce((t, r) => t + r.opens, 0), was = on(day);
  if (!was.length) return ["👀 No Last Comp pages were counted yesterday, so the count may have stopped."];
  const weekAgo = sum(on(addDays(day, -7))), kinds = new Map(), posts = was.filter((r) => r.kind === "post").sort((a, b) => b.opens - a.opens);
  for (const r of was) kinds.set(r.kind, (kinds.get(r.kind) || 0) + r.opens);
  const top = [...kinds].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, c]) => `${WORDS[k] || k} ${c.toLocaleString("en-GB")}`);
  return [`👀 Last Comp was opened ${n(sum(was), "time")} yesterday${weekAgo ? `, ${weekAgo.toLocaleString("en-GB")} a week before` : ""}`, top.join(", "),
    posts.length > 0 && `From posts: ${posts.slice(0, 3).map((p) => `${p.key} ${p.opens.toLocaleString("en-GB")}`).join(", ")}`].filter(Boolean);
}

/** What to say the moment it matters, or null. One message a day for each. */
export function lookupsWarning(l) {
  if (l?.mode === "full") return { job: "lookups-full", say: `⚠️ Last Comp has used up today's price lookups (${l.visitors.today.toLocaleString("en-GB")} by visitors${l.usage ? `, ${l.usage.left.toLocaleString("en-GB")} left this month` : ""}). Cards we've priced before still work. New ones say to try tomorrow.\n\nMore can be bought at sold-comps.com.` };
  if (l?.mode === "tight") return { job: "lookups-tight", say: `👀 Last Comp is busy: visitors have used ${l.visitors.today.toLocaleString("en-GB")} price lookups today${l.usage ? `, and ${l.usage.left.toLocaleString("en-GB")} are left this month` : ""}. Everything still works. It's now using prices it already holds where it can.` };
  return null;
}

/** `null` for a part we couldn't read, and why is in `unread`. */
export function message({ now, orders, sales, showMoney, catalogue, market, pages, lookups, wrong, unread = [], late = false }) {
  const today = londonDay(now), out = [];
  const p = (...lines) => out.push(lines.filter(Boolean).join("\n"));
  p(`Good morning. ${new Date(`${today}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}`, late && "This should have come at 7. Jobs are starting late.");
  if (wrong.length) p("⚠️ Needs a look", ...wrong.map((w) => `• ${w}`));
  if (orders) p(orders.orders ? `📦 ${n(orders.orders, "order")} to pack, ${n(orders.cards, "card")}` : "📦 No orders waiting", orders.labelled > 0 && `${n(orders.labelled, "label")} already printed`, orders.partial && "Orders with a label already printed may be missing from this.");
  if (sales) p(sales.sales ? `💷 Yesterday: ${n(sales.sales, "sale")}, ${n(sales.cards, "card")}${showMoney ? `, ${pounds(sales.revenue)}` : ""}` : "💷 No eBay sales yesterday",
    showMoney && sales.sales > 0 && (sales.costed ? `Est. profit after eBay fees: ${pounds(sales.profit)}${sales.costed < sales.sales ? `, on the ${sales.costed} with a cost saved` : ""}` : "No costs saved for these, so no profit figure."),
    !showMoney && "This is a group chat, so the money is left out.");
  if (catalogue?.added || catalogue?.left) p(`🃏 ${n(catalogue.added, "new card")} added to Last Comp`, catalogue.left > 0 && `${n(catalogue.left, "more", "more")} it wasn't sure of`);
  const b = market && market.asOf >= addDays(today, -2) ? market.boards?.all?.week : null;
  if (b?.up?.length || b?.down?.length) p("📈 Biggest moves this week (Cardmarket averages)", ...b.up.slice(0, 3).map(move), ...b.down.slice(0, 2).map(move));
  const seen = pagesLine(pages, now);
  if (seen) p(...seen);
  const l = lookupsLine(lookups, now);
  if (l) p(...l);
  if (unread.length) p(`I couldn't read: ${unread.join(", ")}.`);
  if (!wrong.length && !unread.length) p("✅ Everything ran overnight");
  return out.join("\n\n");
}
