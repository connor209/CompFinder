/**
 * Auto mode for the daily posts: off unless it can be read and says on, and
 * every reason a post still waits for a press. The two jobs are run for real,
 * with `fetch` and the clock replaced before they start, so nothing leaves here.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { NOT_SET_UP, answerAuto, autoStops, autoWord, chatMark, cleanWeek, daysBack, isOn, onPress, readOnPress } from "../apps/public/lib/social/auto.js";
import { press } from "../apps/public/lib/social/queue.js";
import { EXPLAINERS } from "../tools/social/explainers.mjs";

const K = "a-key", CHAT = "-100123", TODAY = "2026-12-28", T = (h, d = TODAY) => Date.parse(`${d}T${h}:00Z`), REV = "0123456789ab", iso = (t) => new Date(t).toISOString();
const row = (o = {}) => ({ day: TODAY, slot: "comp", rev: REV, status: "pending", caption: "words", files: ["https://x.test/1.jpg"], why: null, due_at: iso(T("08:00")), until_at: iso(T("22:00")), results: {}, decided_at: null, nudged_at: iso(T("07:00")), shown_rev: REV, shown_at: iso(T("02:05")), trouble: null, ...o });
const on = { id: 1, is_on: true, changed_at: iso(T("12:00", "2026-12-20")), why: null, chat: chatMark(K, CHAT) }, off = { ...on, is_on: false };

// The switch: only a plain yes counts.
for (const s of [null, undefined, {}, off, { ...on, is_on: "true" }, { ...on, is_on: 1 }, { ...on, changed_at: null }]) assert.equal(isOn(s), false);
assert.equal(isOn(on), true);

// One post.
const stops = (o, sw = on, now = T("08:01")) => autoStops(row(o), sw, { now, wake: T("07:00") });
assert.equal(stops(), null);
assert.match(stops({}, null), /off/); assert.match(stops({}, off), /off/);
for (const status of ["held", "rejected", "failed", "posting", "posted", "approved"]) assert.ok(stops({ status }), status);
for (const [why, o] of Object.entries({ "pressed and undone": { decided_at: iso(T("07:10")) }, "held": { why: "a gap" }, "held once": { trouble: "held" }, "rejected, then drawn again": { trouble: "rejected" }, "no picture": { files: [] }, "no words": { caption: "" }, "drawn again since": { rev: "ffffffffffff" }, "never shown": { shown_rev: null, shown_at: null }, "shown at no time": { shown_at: null }, "shown just now": { shown_at: iso(T("07:45")) }, "no time on it": { due_at: null }, "too late": { until_at: iso(T("08:00")) } })) assert.ok(stops(o), why);
assert.equal(stops({ shown_at: iso(T("07:30")) }), null); assert.ok(stops({ due_at: iso(T("07:20")) }), "two in the morning isn't notice");
assert.match(stops({}, { ...on, changed_at: iso(T("08:30")) }), /before auto mode/, "switching it on doesn't send what was already due");
// A promise of a reply is ours to keep, wherever on the post it is made.
const promises = EXPLAINERS.filter((e) => /\b(reply|answer you|get back to you)\b/i.test(JSON.stringify(e)));
assert.deepEqual(promises.map((e) => e.id), ["whats-it-worth"]);
for (const e of EXPLAINERS) assert.equal(!!stops({ slot: "explainer", caption: e.caption }), promises.includes(e), e.id);

// A clean week.
const went = { results: { instagram: { id: "1" } }, status: "posted" }, week = () => Array.from({ length: 7 }, (_, i) => row({ day: daysBack(TODAY, i + 1), ...went }));
const spoil = (o, i = 3) => { const w = week(); w.push(row({ day: w[i].day, slot: "top", ...went, ...o })); return cleanWeek(w, TODAY); };
assert.deepEqual(cleanWeek(week(), TODAY), { ok: true, why: [] });
for (const o of [{}, { status: "pending", results: {} }, { status: "held", results: {} }]) assert.ok(spoil(o).ok);
for (const o of [{ status: "failed" }, { status: "rejected", results: {} }, { status: "posting" }, { status: "approved", results: {} }, { status: "odd" }, { trouble: "failed" }, { trouble: "rejected" }, { results: {} }, { results: { instagram: { id: "1" }, tiktok: { unsure: true } } }]) for (const i of [0, 6]) assert.equal(spoil(o, i).ok, false, JSON.stringify(o));
assert.match(spoil({ status: "rejected" }, 0).why[0], /^Sunday 27 December: Top 5 was rejected\.$/);
for (let i = 0; i < 7; i++) { assert.equal(cleanWeek(week().filter((_, n) => n !== i), TODAY).ok, false, "a missing day"); assert.equal(cleanWeek(week().map((r, n) => (n === i ? { ...r, status: "pending", results: {} } : r)), TODAY).ok, false, "a day nothing went out"); }
for (const bad of [null, undefined, [], {}]) assert.equal(cleanWeek(bad, TODAY).ok, false);
assert.ok(cleanWeek([...week(), row({ day: daysBack(TODAY, 8), status: "failed" }), row({ status: "rejected" })], TODAY).ok, "only the seven full days");

// What is typed.
for (const [t, w] of Object.entries({ "auto on": "on", "Auto On": "on", " /auto on ": "on", "/auto@lc_bot on": "on", "auto mode on.": "on", "auto off": "off", "AUTO OFF!": "off", "auto-off": "off", "turn auto off": "off", "auto on off": "off", "auto stop": "off", auto: "status", "auto status": "status", "auto on tomorrow": "status", "auto on?": "status", "don't put auto on": null, automatic: null, on: null, "": null })) assert.equal(autoWord(t), w, t);
assert.equal(autoWord(undefined), null);
const NOW = T("12:00"), btn = onPress(K, CHAT, NOW);
assert.ok(Buffer.byteLength(btn) <= 64); assert.equal(readOnPress(K, CHAT, btn, NOW + 1000), NOW);
for (const [why, a] of Object.entries({ "another chat": [K, "9", btn, NOW], "another key": ["b", CHAT, btn, NOW], "no key": ["", CHAT, btn, NOW], "run out": [K, CHAT, btn, NOW + 11 * 60000], "from the future": [K, CHAT, btn, NOW - 1], "a later time": [K, CHAT, btn.replace(/\|\w+\|/, `|${(NOW + 5).toString(36)}|`), NOW + 10], extra: [K, CHAT, `${btn}|x`, NOW], "an approval": [K, CHAT, press(K, CHAT, "ok", row()), NOW] })) assert.equal(readOnPress(...a), null, why);

// The conversation.
const shop = (sw = off, posts = week(), o = {}) => { const s = { sw: sw && { ...sw }, sets: 0, read: async () => s.sw, posts: async () => posts, set: async (is_on, { before }) => { s.sets++; if (before && (s.sw.is_on || Date.parse(s.sw.changed_at) >= before)) return false; Object.assign(s.sw, { is_on, changed_at: iso(NOW + 1) }); return true; }, ...o }; return s; };
const say = (s, word, o = {}) => answerAuto(s, o.key ?? K, o.chat ?? CHAT, word, NOW + 1000, o.made);
let s = shop(), a = await say(s, "on");
assert.equal(s.sets, 0, "asking changes nothing"); assert.match(a.button.callback_data, /^auto\|/); assert.match(a.text, /Reject always stops one/);
a = await say(s, "confirm", { made: NOW }); assert.equal(s.sw.is_on, true); assert.match(a.text, /^Auto mode is on\./);
a = await say(s, "off"); assert.equal(s.sw.is_on, false); assert.equal(a.button, undefined); assert.match(a.text, /^Auto mode is off\./);
a = await say(s, "confirm", { made: NOW }); assert.equal(s.sw.is_on, false, "an old button can't undo auto off"); assert.match(a.text, /Nothing changed/);
for (const w of ["on", "confirm"]) for (const posts of [[], week().slice(1), [...week(), row({ status: "failed" })], [...week(), row({ ...went, results: { facebook: { unsure: true } } })]]) { s = shop(off, posts); a = await say(s, w, { made: NOW }); assert.equal(s.sets, 0); assert.match(a.text, /stays off/); assert.equal(a.button, undefined); }
s = shop(); await say(s, "confirm"); assert.equal(s.sets, 0, "no button, no switch");
for (const w of ["on", "off", "confirm", "status"]) {
  for (const [sw, o] of [[off, { chat: "9" }], [on, { chat: "9" }], [null, {}], [{ ...off, chat: null }, {}], [off, { key: "" }]]) { s = shop(sw); a = await say(s, w, { made: NOW, ...o }); assert.equal(a.text, NOT_SET_UP); assert.equal(s.sets, 0); assert.equal(a.button, undefined); }
  s = shop(off, week(), { read: async () => { throw new Error("down"); } }); assert.match((await say(s, w, { made: NOW })).text, /nothing has changed/); assert.equal(s.sets, 0);
  s = shop(off, week(), { read: async () => { throw Object.assign(new Error("x"), { missing: true }); } }); assert.equal((await say(s, w, { made: NOW })).text, NOT_SET_UP);
}
s = shop(off, week(), { posts: async () => { throw new Error("down"); } }); assert.match((await say(s, "on")).text, /stays off/);
s = shop(on, [], { set: async () => { throw new Error("down"); } }); assert.match((await say(s, "off")).text, /may still be on/);
assert.match((await say(shop(on, []), "status")).text, /^Auto mode is on, since/); assert.match((await say(shop({ ...off, why: "Top 5 went wrong." }), "status")).text, /switched itself off: Top 5 went wrong\.[\s\S]*you can send auto on/);

// The two jobs themselves. This part runs before them, in their process.
function stage() {
  const S = JSON.parse(process.env.STAGE), Real = Date, sent = [], posted = [];
  globalThis.Date = class extends Real { constructor(...x) { x.length ? super(...x) : super(S.now); } static now() { return S.now; } };
  const bad = (code, status = 400) => new Response(JSON.stringify({ code, message: code }), { status });
  const same = (x, v) => (x === null || x === undefined ? "null" : typeof x === "string" && /^\d{4}-.*T/.test(x) ? String(Real.parse(x)) : String(x)) === (/^\d{4}-.*T/.test(v) ? String(Real.parse(v)) : v);
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url), body = typeof init.body === "string" ? JSON.parse(init.body) : null;
    if (u.host === "api.telegram.org") { sent.push({ method: u.pathname.split("/").pop(), ...body }); if (S.onSay && JSON.stringify(body).includes(S.onSay)) Object.assign(S.social_posts[0], S.then); return Response.json({ ok: true, result: {} }); }
    if (u.host === "graph.facebook.com") {
      if (u.pathname.endsWith("/me")) { return Response.json({ id: "P", name: "LC", instagram_business_account: { id: "I" } }); }
      if (u.pathname.endsWith("/me/accounts")) return bad("no");
      if (u.searchParams.get("fields")) return Response.json({ status_code: "FINISHED" });
      if (/media_publish|feed|photo_stories/.test(u.pathname)) { if (S.meta === "drop") throw new Error("reset"); if (S.meta === "no") return Response.json({ error: { message: "no" } }, { status: 400 }); posted.push(u.pathname); }
      return Response.json({ id: "1", post_id: "1" });
    }
    if (u.pathname.startsWith("/storage/")) return Response.json({});
    const table = u.pathname.split("/").pop(), rows = S[table], wants = u.search + (init.body || ""), write = init.method === "PATCH";
    if (table === "social_auto" && S.broken && (S.broken === "read" ? !write : write)) return bad("XX000");
    if (!rows) return bad("PGRST205", 404);
    if (S.old && /shown_|trouble/.test(wants)) return bad(write ? "PGRST204" : "42703");
    if (init.method === "POST") { for (const r of body) { const i = rows.findIndex((x) => x.day === r.day && x.slot === r.slot); if (i >= 0) Object.assign(rows[i], r); else rows.push({ ...r }); } return Response.json([]); }
    let got = rows;
    for (const [col, f] of u.searchParams) { const [, op, v] = /^(eq|is|neq|gt|gte|lt|lte)\.(.*)$/.exec(f) || []; if (!op) continue;
      got = got.filter((r) => { const x = r[col], n = (y) => (/^\d{4}-/.test(y) ? Real.parse(y) : y); return op === "eq" || op === "is" ? same(x, v) : op === "neq" ? !same(x, v) : op === "gt" ? n(x) > n(v) : op === "gte" ? n(x) >= n(v) : op === "lt" ? n(x) < n(v) : n(x) <= n(v); }); }
    if (S.rejectAt && write && body.status === "posting" && /pending/.test(wants)) return Response.json([]);
    if (write) got.forEach((r) => Object.assign(r, body));
    return Response.json(got);
  };
  process.on("exit", () => process.stdout.write(`\nSTAGE${JSON.stringify({ sent, posted, social_posts: S.social_posts, sw: S.social_auto?.[0] })}`));
}
const run = (script, args, S) => {
  const r = spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(`(${stage})()`)}`, fileURLToPath(new URL(script, import.meta.url)), ...args], { encoding: "utf8", timeout: 30000, env: { PATH: process.env.PATH, NEXT_PUBLIC_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "s", AUDIT_TOKEN: K, TELEGRAM_BOT_TOKEN: "BOTSECRET", TELEGRAM_CHAT_ID: CHAT, META_PAGE_TOKEN: "METASECRET", STAGE: JSON.stringify(S) } });
  assert.equal(r.status, 0, r.stderr + r.stdout); assert.ok(!/BOTSECRET|METASECRET/.test(r.stdout + r.stderr));
  const o = JSON.parse(r.stdout.split("\nSTAGE")[1]); return { ...o, said: o.sent.map((m) => m.text || m.caption || "").join("\n---\n") };
};
const publish = (o = {}) => run("publish-social.mjs", [], { now: T("08:01"), social_auto: [on], social_posts: [row()], ...o });

let p = publish(); assert.equal(p.posted.length, 2); assert.equal(p.social_posts[0].status, "posted"); assert.match(p.said, /Auto mode posted: Comp of the Day, on Instagram and Facebook\. You hadn't approved/); assert.equal(p.sw.is_on, true);
for (const [why, o] of Object.entries({
  "off": { social_auto: [off] }, "no switch": { social_auto: [] }, "no migration": { social_auto: undefined, old: true }, "switch can't be read": { broken: "read" },
  "rejected": { social_posts: [row({ status: "rejected", decided_at: iso(T("07:30")) })] }, "held": { social_posts: [row({ status: "held" })] }, "held once": { social_posts: [row({ trouble: "held" })] },
  "undone": { social_posts: [row({ decided_at: iso(T("07:30")) })] }, "drawn again": { social_posts: [row({ shown_rev: "ffffffffffff" })] },
  "rejected as it was being taken": { rejectAt: true }, "too late": { now: T("22:01") }, "yesterday's": { social_posts: [row({ day: "2026-12-27" })] }
})) { p = publish(o); assert.deepEqual(p.posted, [], why); assert.ok(!/Auto mode posted/.test(p.said), why); assert.notEqual(p.social_posts[0].status, "posted", why); }
// Approved goes out whatever the switch says, and isn't called auto mode's.
for (const o of [{ social_auto: [off] }, { social_auto: undefined, old: true }, { broken: "read" }]) { p = publish({ ...o, social_posts: [row({ status: "approved" })] }); assert.equal(p.posted.length, 2); assert.match(p.said, /Posted: Comp/); assert.ok(!/Auto mode/.test(p.said)); }
// Anything going wrong switches it off, says so, and nothing after it goes by itself.
const two = (o = {}) => [row(o), row({ slot: "top", due_at: iso(T("08:01")) })];
for (const [why, o] of Object.entries({ "turned down": { meta: "no", social_posts: two() }, "never answered": { meta: "drop", social_posts: two() }, "an approved one failed": { meta: "no", social_posts: two({ status: "approved" }) }, "left part way": { social_posts: two({ status: "posting" }) }, "failed earlier": { social_posts: two({ status: "failed" }) }, "unsure earlier": { social_posts: two({ status: "posted", results: { facebook: { unsure: true } } }) }, "stuck yesterday": { social_posts: two({ day: "2026-12-27", status: "posting" }) } })) {
  p = publish(o); assert.equal(p.sw.is_on, false, why); assert.deepEqual(p.posted, [], why); assert.equal(p.said.split("switched itself off").length, 2, why); assert.equal(p.social_posts[1].status, "pending", why); assert.ok(p.sw.why);
}
p = publish({ meta: "no", broken: "write", social_posts: two() }); assert.match(p.said, /that didn't save[\s\S]*Send auto off/); assert.equal(p.social_posts[1].status, "pending", "and still nothing more this run");
p = publish({ meta: "no", old: true, social_auto: undefined, social_posts: [row({ status: "approved" })] }); assert.equal(p.social_posts[0].status, "failed"); assert.ok(!/Auto mode/.test(p.said));
// The chat: saved the first time, and a different one starts with it off.
p = publish({ social_auto: [{ ...off, chat: null }] }); assert.equal(p.sw.chat, chatMark(K, CHAT)); assert.ok(!p.sw.chat.includes("100123"));
p = publish({ social_auto: [{ ...on, chat: "another" }] }); assert.equal(p.sw.is_on, false); assert.equal(p.sw.chat, chatMark(K, CHAT)); assert.deepEqual(p.posted, []);
// The morning.
const early = { now: T("07:01"), social_posts: [row({ nudged_at: null }), row({ slot: "explainer", caption: EXPLAINERS.find((e) => e.id === "whats-it-worth").caption, nudged_at: null, due_at: iso(T("20:30")) })] };
p = publish(early); assert.deepEqual(p.posted, []); assert.match(p.said, /unless you press Reject:\n08:00 Comp of the Day\n\nThese need your Approve:\n20:30 Explainer: it promises/);
p = publish({ ...early, social_auto: [off] }); assert.match(p.said, /2 posts are waiting for you/); assert.ok(!/Auto/.test(p.said));

// The message with the drawings.
const dir = mkdtempSync(join(tmpdir(), "auto-"));
try {
  writeFileSync(join(dir, "4-video.mp4"), "x"); writeFileSync(join(dir, "day.json"), JSON.stringify({ day: TODAY, held: {}, captions: { video: "Top 5." } }));
  const queue = (o = {}) => run("queue-social.mjs", ["--out", dir], { now: T("02:05"), social_auto: [on], social_posts: [], ...o }), video = (x) => x.social_posts.find((r) => r.slot === "video");
  p = queue(); assert.match(p.said, /AUTO MODE IS ON/); assert.match(p.said, /Goes out by itself unless you press Reject/); assert.equal(video(p).shown_rev, video(p).rev); assert.ok(video(p).shown_at);
  p = queue({ social_auto: [off] }); assert.match(p.said, /Nothing goes out unless you approve it/); assert.ok(!/auto/i.test(p.said)); assert.equal(video(p).shown_rev, video(p).rev, "so it can be switched on the same day");
  p = queue({ social_auto: undefined, old: true }); assert.match(p.said, /Nothing goes out unless you approve it/); assert.equal(video(p).status, "pending");
  p = queue({ social_posts: [row({ slot: "video", status: "rejected" })] }); assert.equal(video(p).trouble, "rejected"); assert.match(p.said, /Needs your Approve: it was rejected earlier/);
  p = queue({ social_posts: [row({ slot: "video", status: "held", trouble: "rejected" })] }); assert.equal(video(p).trouble, "rejected", "held doesn't hide a rejection");
} finally { rmSync(dir, { recursive: true, force: true }); }

// The table starts off, a second run leaves it alone, and only our key reads it. Nothing but the press can turn it on.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), sql = read("supabase/migrations/066_auto_posts.sql"), route = read("apps/public/app/api/social/telegram/route.js");
assert.match(sql, /is_on boolean not null default false/); assert.match(sql, /on conflict \(id\) do nothing/); assert.match(sql, /enable row level security/); assert.match(sql, /revoke all on public\.social_auto from anon, authenticated/); assert.ok(!/is_on\s*=|true/i.test(sql.replace(/^--.*$/gm, "")));
for (const f of ["scripts/publish-social.mjs", "scripts/queue-social.mjs"]) assert.ok(!/is_on: (?!false)/.test(read(f)), `${f} can't switch it on`);
assert.equal((read("apps/public/lib/social/auto.js").match(/store\.set\(true/g) || []).length, 1);
assert.ok(route.indexOf("status: 401") < route.indexOf("autoWord(said"), "Telegram's secret first"); assert.match(route, /if \(before\) q = q\.eq\("is_on", false\)\.lt\("changed_at"/);
console.log("auto posts: ok");
