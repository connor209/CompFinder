/** The morning message: what it may say, who may ask, and that a failed job is never silent. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { KEY_MINUTES, appUrl, countWaiting, keyFits, useKey } from "../apps/app/lib/job-report.js";
import { countPage, countable, pageKind } from "../apps/public/lib/page-counts.js";
import { JOBS, lastDue, lookupsWarning, message, pagesLine, problems, ran, salesTotals } from "./lib/morning.mjs";

const T = (s) => Date.parse(s), winter = T("2026-12-29T07:00:00Z"), summer = T("2026-07-01T06:00:00Z");
// A job still inside its time is judged on the day before.
assert.equal(lastDue(JOBS.tracker, winter), T("2026-12-28T06:40:00Z"));
assert.equal(lastDue(JOBS.sync, winter), T("2026-12-29T03:00:00Z"));
for (const j of ["sync", "lab", "prices", "posts", "market"]) assert.equal(new Date(lastDue(JOBS[j], summer)).toISOString().slice(0, 10), "2026-07-01", `${j} is today's by 7 in summer`);
assert.ok(ran(JOBS.market, ["2026-12-29T05:24:00Z"], winter)); assert.ok(!ran(JOBS.market, ["2026-12-28T05:24:00Z"], winter)); assert.ok(!ran(JOBS.market, [], winter));
assert.ok(ran(JOBS.tracker, ["2026-12-28T08:00:00Z"], winter));
assert.ok(!ran(JOBS.tracker, ["2026-12-29T02:05:00Z"], winter), "the posts' own lookups aren't the tracker's");

const good = { sync: ["2026-12-29T03:10:00Z"], lab: ["2026-12-29T03:50:00Z"], prices: ["2026-12-29T04:31:00Z"], posts: ["2026-12-29T07:00:00Z"], market: ["2026-12-29T05:24:00Z"], tracker: ["2026-12-28T08:00:00Z"] };
const at = (o) => problems({ now: winter, times: good, user: "us", ...o });
assert.deepEqual(at({}), []);
assert.deepEqual(at({ times: { ...good, sync: [] } }), ["The eBay sync didn't run or didn't finish."]);
assert.deepEqual(at({ times: {} }), [], "what we couldn't read isn't called missed here");
const failures = [{ user: "us", step: "sales", error: "eBay didn't answer" }, { user: "them", step: "sales", error: "THEIRS" }];
assert.deepEqual(at({ reports: { sync: { detail: { failures, incomplete: [{ user: "them" }] } } } }), ["eBay sync, sales: eBay didn't answer"]);
assert.match(at({ reports: { lab: { detail: { results: [{ userId: "us", ok: true, oversold: 2 }, { userId: "them", ok: false, error: "THEIRS" }] } } } }).join(), /^2 lab sales with no copy/);
assert.match(at({ timer: { key: true, status: 401 } })[0], /401/); assert.match(at({ timer: { key: false } })[0], /no GitHub key/);
assert.deepEqual(at({ timer: { key: true, status: 204, expires: "2027-03-01 10:00:00 UTC" } }), []);
assert.match(at({ timer: { key: true, status: 204, expires: "2027-01-05 10:00:00 UTC" } })[0], /in 6 days/);
assert.deepEqual(at({ timer: { key: true, status: null, expires: null } }), []);

// One game stopping used to hide behind the others.
assert.deepEqual(at({ priceGames: [{ game: "pokemon", last_run_at: "2026-12-20T04:30:00Z" }, { game: "magic", last_run_at: "2026-12-28T04:38:00Z" }, { game: "yugioh", last_run_at: "2026-11-14T04:40:00Z" }] }), ["Cardmarket prices have stopped for yugioh (last saved 14 November)."]);
assert.match(readFileSync(new URL("./morning.mjs", import.meta.url), "utf8"), /times\.prices = sources\.filter\(\(s\) => s\.game === "pokemon"\)/);

// Sales: a missing cost is unknown, never free.
const t = salesTotals([{ line_item_id: "1", ebay_item_id: "a", quantity: 1, sold_pence: 1000 }, { line_item_id: "2", ebay_item_id: "b", quantity: 2, sold_pence: 500 }, { line_item_id: "3", ebay_item_id: "b", quantity: 1, sold_pence: null }], { listingCosts: [{ ebay_item_id: "a", cost_pence: 300 }], cards: [{ reserved_line: "2#1", cost_pence: 10 }], feePct: 10 });
assert.deepEqual(t, { sales: 3, cards: 4, revenue: 1500, profit: 600, costed: 1 });

const base = { now: winter, orders: { orders: 12, cards: 17, labelled: 3 }, sales: t, showMoney: true, catalogue: { added: 43, left: 12 }, wrong: [],
  market: { asOf: "2026-12-29", boards: { all: { week: { up: [{ name: "Umbreon VMAX", number: "215", set: "Evolving Skies", pct: 0.24, wasPence: 80000, pence: 99200 }], down: [] } } } } };
const all = message(base);
for (const s of ["Tuesday 29 December", "12 orders to pack, 17 cards", "3 labels already printed", "3 sales, 4 cards, £15.00", "£6.00, on the 1 with a cost saved", "43 new cards", "+24%  Umbreon VMAX 215, Evolving Skies: £800 to £992", "Everything ran overnight"]) assert.ok(all.includes(s), `says ${s}`);
assert.ok(!all.includes("—"));
// The month's price lookups.
const L = (left, mode = "open") => ({ mode, visitors: { today: 900, yesterday: 41 }, usage: { limit: 10000, left, resetAt: "2027-01-14T10:00:00Z" } });
assert.ok(!/lookups/.test(all), "nothing is said when we couldn't read them");
assert.match(message({ ...base, lookups: L(8000) }), /8,000 left of 10,000, until 14 January\nVisitors used 41 yesterday\n\n/);
assert.match(message({ ...base, lookups: L(3200) }), /cut to \d+ a day/); assert.match(message({ ...base, lookups: L(900) }), /paused to keep 100 a day/);
assert.equal(lookupsWarning(L(5000)), null); assert.equal(lookupsWarning(null), null);
assert.notEqual(lookupsWarning(L(3000, "tight")).job, lookupsWarning(L(0, "full")).job, "being busy and being out are two messages");
assert.match(lookupsWarning(L(0, "full")).say, /900 by visitors, 0 left/);
const group = message({ ...base, showMoney: false });
assert.ok(!/£15|£6\.00|profit/.test(group) && /group chat/.test(group), "no money in a group");
const bad = message({ ...base, orders: null, unread: ["orders to pack"] });
assert.ok(/couldn't read: orders to pack/.test(bad) && !/No orders|Everything ran/.test(bad), "unread is never nothing, or fine");
assert.ok(!message({ ...base, wrong: ["x"] }).includes("Everything ran"));
assert.ok(!message({ ...base, market: { ...base.market, asOf: "2026-12-20" } }).includes("Biggest moves"), "old moves aren't this week's");
assert.match(message({ ...base, late: true }), /should have come at 7/);

// Pages opened: quiet until it exists, and a count that stops says so.
const P = (day, kind, opens, key = "") => ({ day, kind, key, opens });
assert.equal(pagesLine(null, winter), null); assert.equal(pagesLine([], winter), null); assert.ok(!/opened/.test(all));
assert.deepEqual(pagesLine([P("2026-12-28", "card", 1080), P("2026-12-28", "post", 12, "gengar"), P("2026-12-28", "post", 30, "151"), P("2026-12-21", "card", 900), P("2026-12-27", "card", 5)], winter),
  ["👀 Last Comp was opened 1,122 times yesterday, 900 a week before", "card pages 1,080, post pages 42", "From posts: 151 30, gengar 12"]);
assert.match(pagesLine([P("2026-12-27", "card", 5)], winter)[0], /may have stopped/);
assert.match(message({ ...base, pages: [P("2026-12-28", "card", 1)] }), /opened 1 time yesterday/);
const kindsOf = (p) => pageKind(p) && Object.values(pageKind(p)).join("|");
for (const [path, want] of [["/", "home|"], ["/card/Umbreon%20215", "card|"], ["/card/x/share.png", null], ["/set/151", "set|"], ["/p/gengar", "post|gengar"], ["/p/a/b", null], ["/p/<x>", null], ["/p", null], ["/studio", null], ["/api/price", null], ["/constructor", null], ["/privacy", null]]) assert.equal(kindsOf(path), want, path);
const ask = (h, method = "GET") => countable({ method, headers: new Headers({ "user-agent": "Mozilla/5.0 (iPhone)", "sec-fetch-dest": "document", ...h }) });
assert.ok(ask({})); assert.ok(!ask({}, "POST")); assert.ok(!ask({ rsc: "1" })); assert.ok(!ask({ "sec-purpose": "prefetch" })); assert.ok(!ask({ "sec-fetch-dest": "image" })); assert.ok(!ask({ "user-agent": "Googlebot/2.1" })); assert.ok(!ask({ "user-agent": "WhatsApp/2" }));
const sent = [], env = { NEXT_PUBLIC_SUPABASE_URL: "https://x", SUPABASE_SERVICE_ROLE_KEY: "k", VERCEL_ENV: "production" };
await countPage("/card/secret card", env, async (u, o) => { sent.push(u + o.body); return { ok: true }; });
assert.deepEqual(sent, ['https://x/rest/v1/rpc/count_page{"p_kind":"card","p_key":""}'], "a kind and nothing else: never which card");
assert.equal(await countPage("/", env, async () => { throw new Error("down"); }), false); assert.equal(await countPage("/", { ...env, VERCEL_ENV: "preview" }, () => assert.fail()), false, "previews aren't visitors"); assert.equal(await countPage("/", {}, () => assert.fail()), false);
assert.match(readFileSync(new URL("../apps/public/app/privacy/page.js", import.meta.url), "utf8"), /How many times each kind of page is opened/);

// The order count: a fresh key, once, and only numbers.
const key = "ab".repeat(32), row = { at: new Date().toISOString(), detail: { user: "us", hash: createHash("sha256").update(key).digest("hex") } };
assert.ok(keyFits(row, key)); assert.ok(!keyFits(row, "cd".repeat(32))); assert.ok(!keyFits(row, "")); assert.ok(!keyFits(null, key)); assert.ok(!keyFits({ ...row, detail: {} }, key));
assert.ok(!keyFits(row, key, Date.now() + KEY_MINUTES * 60000 + 1000), "it runs out");
let kept = [row];
const q = (get) => new Proxy({}, { get: (_, k) => (k === "then" ? (ok) => ok({ data: get() }) : () => q(get)) });
const db = { from: () => ({ select: () => q(() => kept), delete: () => q(() => { const g = kept; kept = []; return g; }) }) };
assert.equal(await useKey(db, "cd".repeat(32)), null); assert.equal(await useKey(db, key), "us"); assert.equal(await useKey(db, key), null, "good once");
assert.deepEqual(countWaiting([{ orderId: "1", quantity: 2, buyer: "x" }, { orderId: "1", quantity: 1 }, { orderId: "2", labelPrinted: true }]), { orders: 2, cards: 4, labelled: 1 });
assert.equal(appUrl({ VERCEL_ENV: "preview", VERCEL_PROJECT_PRODUCTION_URL: "x" }), null);

// Every job on a timer tells us when it fails, and this one doesn't print our sales in a public log.
const dir = new URL("../.github/workflows/", import.meta.url);
for (const f of readdirSync(dir)) { const s = readFileSync(new URL(f, dir), "utf8"); if (/^\s+- cron:/m.test(s)) assert.match(s, /failure\(\) \|\| cancelled\(\)[\s\S]*tell-social\.mjs/, `${f} fails silently`); }
assert.ok(!readFileSync(new URL("morning.yml", dir), "utf8").includes("--print"));
for (const [p, job] of [["cron/sync", "ebay-sync"], ["lab/sweep", "lab-check"]]) assert.ok(readFileSync(new URL(`../apps/app/app/api/${p}/route.js`, import.meta.url), "utf8").includes(`reportJob(admin, "${job}"`));
console.log("✓ The morning message says what ran, keeps money private, and no timed job fails silently.");
