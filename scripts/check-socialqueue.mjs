/** Approving and posting the daily posts: nothing without a press, never twice, and no key let out. */
import { CAPTIONS } from "../tools/social/words.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACTIONS, NAMES, buttons, hookSecret, press, readPress, refusal } from "../apps/public/lib/social/queue.js";
import { BUFFER_SLOT, keyWarning, makeBuffer, titleOf, wordsFor } from "../tools/social/buffer.mjs";
import { KIND, LABEL, makeMeta, sendPost } from "../tools/social/meta.mjs";
import { makeTelegram } from "../tools/social/telegram.mjs";

const K = "a-key", CHAT = "-1001234567890", row = { day: "2026-12-28", slot: "answer", rev: "0123456789ab", status: "pending", due_at: "2026-12-28T08:00:00Z", until_at: "2999-01-01T00:00:00Z" };
// The buttons.
for (const slot of Object.keys(NAMES)) for (const a of Object.keys(ACTIONS)) {
  const d = press(K, CHAT, a, { ...row, slot });
  assert.ok(Buffer.byteLength(d) <= 64, `${d} is over Telegram's 64 bytes`);
  assert.deepEqual(readPress(K, CHAT, d), { action: a, day: row.day, slot, rev: row.rev });
}
const good = press(K, CHAT, "ok", row);
for (const [why, args] of Object.entries({ "another chat": [K, "999", good], "another key": ["b", CHAT, good], "no key": ["", CHAT, good], "reject turned into approve": [K, CHAT, press(K, CHAT, "no", row).replace(/^no/, "ok")], "another day": [K, CHAT, good.replace("12-28", "12-29")], "another drawing": [K, CHAT, good.replace("0123456789ab", "0123456789ac")], "an unknown action": [K, CHAT, good.replace(/^ok/, "constructor")], nothing: [K, CHAT, undefined], extra: [K, CHAT, `${good}|x`] })) assert.equal(readPress(...args), null, why);
assert.match(hookSecret(K), /^[\w-]{1,256}$/);
assert.equal(Object.values(ACTIONS).filter((a) => a.to === "approved").flatMap((a) => a.from).filter((s) => ["held", "posting", "posted"].includes(s)).length, 0, "a held or posted one can't be approved");
assert.deepEqual(buttons(K, CHAT, { ...row, status: "posted" }).inline_keyboard, []);
assert.match(buttons(K, CHAT, { ...row, status: "approved" }, Date.parse("2026-12-28T06:00:00Z")).inline_keyboard[0][0].text, /goes out 08:00\. Undo/);
assert.match(refusal({ ...row, rev: "x" }, row.rev), /newer/); assert.match(refusal({ ...row, status: "posted" }, row.rev), /already been posted/);

// Meta, faked.
const fake = (over = {}) => {
  const calls = []; let n = 0;
  const f = async (url, init = {}) => {
    const path = url.replace(/^https:\/\/[^/]+\/(v27\.0\/)?/, ""), body = typeof init.body === "string" ? JSON.parse(init.body) : init.body; calls.push({ path, body, init, url });
    for (const [k, v] of Object.entries(over)) if (path.includes(k)) { if (v === "drop") throw new Error("reset"); return new Response(JSON.stringify(v), { status: v.error ? 400 : 200 }); }
    if (path.includes("status_code")) return Response.json({ status_code: "FINISHED" });
    if (path.startsWith("me/accounts")) return Response.json({ error: { message: "nonexisting field (accounts)" } }, { status: 400 });
    if (path.startsWith("me?")) return Response.json({ id: "P", name: "Last Comp", instagram_business_account: { id: "I", username: "lastcomp" } });
    return Response.json({ id: `c${++n}`, video_id: "v1", post_id: "p1", success: true });
  };
  return { calls, meta: makeMeta("SECRET", { fetch: f, sleep: async () => {} }), paths: () => calls.filter((c) => c.init.method === "POST").map((c) => c.path) };
};
const go = async (slot, files, over, results = {}) => { const m = fake(over), kept = [], r = await sendPost(m.meta.to, await m.meta.who(), { slot, files, caption: "words", results }, async (x) => kept.push(structuredClone(x))); return { ...r, kept, m }; };
assert.deepEqual(Object.keys(KIND).sort(), Object.keys(NAMES).sort());

let r = await go("top", ["a", "b", "c"]);
assert.deepEqual(r.wrong, []); assert.ok(r.results.instagram.id && r.results.facebook.id);
assert.deepEqual(r.m.paths(), ["I/media", "I/media", "I/media", "I/media", "I/media_publish", "P/photos", "P/photos", "P/photos", "P/feed"]);
const [, , , , whole] = r.m.calls.filter((c) => c.path === "I/media").map((c) => c.body).concat(null), album = r.m.calls.filter((c) => c.path === "I/media")[3].body;
assert.equal(whole, null); assert.deepEqual([album.media_type, album.children, album.caption], ["CAROUSEL", "c1,c2,c3", "words"], "in order, words on the carousel");
assert.ok(r.m.calls.filter((c) => c.path === "P/photos").every((c) => c.body.published === false), "never five posts instead of one");
assert.ok(r.m.calls.every((c) => !c.url.includes("SECRET")), "the token never goes in an address");
r = await go("quiz", ["a"]); assert.deepEqual(r.m.paths(), ["I/media", "I/media_publish", "P/photos", "P/photo_stories"]); assert.equal(r.m.calls.find((c) => c.path === "I/media").body.media_type, "STORIES");
r = await go("guess", ["https://x.test/v.mp4", "https://x.test/v.jpg"]); assert.deepEqual(r.m.paths(), ["I/media", "I/media_publish", "P/video_reels", "video-upload/v27.0/v1", "P/video_reels"]); assert.equal(r.m.calls.find((c) => c.path === "I/media").body.video_url, "https://x.test/v.mp4");
r = await go("video", ["https://x.test/v.mp4"]); assert.deepEqual(r.m.paths(), ["I/media", "I/media_publish", "P/video_reels", "video-upload/v27.0/v1", "P/video_reels"]);
// A system user's key: swapped for its one Page's. Two Pages is a refusal, not a guess.
const page = (n) => ({ id: `P${n}`, name: `Page ${n}`, access_token: `PAGE${n}`, instagram_business_account: { id: "I", username: "lastcomp" } });
{ const m = fake({ "me/accounts": { data: [page(1)] } }), w = await m.meta.who(); assert.equal(w.page, "P1"); await sendPost(m.meta.to, w, { slot: "comp", files: ["a"], caption: "x" }, async () => {});
  assert.ok(m.calls.slice(1).every((c) => c.init.headers.Authorization === "Bearer PAGE1")); }
await assert.rejects(fake({ "me/accounts": { data: [page(1), page(2)] } }).meta.who(), /2 Pages \(Page 1, Page 2\)/);
await assert.rejects(fake({ "me/accounts": { data: [] } }).meta.who(), /hasn't been given a Page/);
// Turned down: tried again next time, on that platform alone.
r = await go("comp", ["a"], { "I/media_publish": { error: { message: "too many" } } });
assert.equal(r.results.instagram, undefined); assert.ok(r.results.facebook.id); assert.match(r.wrong[0], /Instagram: too many/);
r = await go("comp", ["a"], {}, { facebook: { id: "1" } }); assert.deepEqual(r.m.paths(), ["I/media", "I/media_publish"], "Facebook already has it");
// What each picture shows goes with it on Instagram, on its own picture, and never costs a post.
{ const sent = async (slot, files, alts, over) => { const m = fake(over), r = await sendPost(m.meta.to, await m.meta.who(), { slot, files, caption: "words", alts }, async () => {}); return { r, media: m.calls.filter((c) => c.path === "I/media").map((c) => c.body) }; };
  let s = await sent("top", ["a", "b"], ["A", "B"]); assert.deepEqual(s.media.map((b) => b.alt_text), ["A", "B", undefined]);
  s = await sent("comp", ["a"], ["A"]); assert.equal(s.media[0].alt_text, "A"); s = await sent("comp", ["a"], null); assert.ok(!("alt_text" in s.media[0]));
  for (const [slot, f] of [["quiz", "a"], ["guess", "https://x.test/v.mp4"]]) { s = await sent(slot, [f], ["A"]); assert.ok(!("alt_text" in s.media[0]), "Instagram takes none on a Reel or a Story"); }
  let n = 0; const picky = makeMeta("S", { sleep: async () => {}, fetch: async (url, init) => (/alt_text/.test(init.body || "") ? (n++, Response.json({ error: { message: "no alt_text" } }, { status: 400 })) : Response.json(url.includes("status_code") ? { status_code: "FINISHED" } : { id: "1" })) });
  r = await sendPost({ instagram: picky.to.instagram }, { ig: "I" }, { slot: "comp", files: ["a"], caption: "w", alts: ["A"] }, async () => {}); assert.deepEqual([r.wrong, n, r.results.instagram.id], [[], 1, "1"], "turned down, the picture still goes"); }
// The posting job runs every ten minutes with nothing installed, and so do these, so nothing they load may need a package.
{ const seen = new Set(), walk = (u) => { if (seen.has(u.href)) return; seen.add(u.href); for (const [, x] of readFileSync(u, "utf8").matchAll(/^\s*(?:import|export)\b[^;]*?from\s+["']([^"']+)["']/gm)) { assert.ok(/^(\.|node:)/.test(x), `${u.pathname} needs ${x}`); if (x[0] === ".") walk(new URL(x, u)); } };
  for (const f of ["publish-social", "watch-lookups", "morning", "tell-social"]) walk(new URL(`./${f}.mjs`, import.meta.url)); assert.ok([...seen].some((u) => u.endsWith("/species.js"))); }
// Never answered: it may be up, so it isn't sent again.
r = await go("comp", ["a"], { "P/feed": "drop" });
assert.deepEqual(r.results.facebook, { unsure: true }); assert.match(r.wrong[0], /may have gone up/);
assert.ok(r.kept.some((k) => k.facebook?.unsure), "and that was written down before it was sent");
r = await go("comp", ["a"], {}, r.results); assert.deepEqual(r.m.paths(), []);
r = await go("comp", ["a"], { "status_code": { status_code: "ERROR", status: "bad file" } }); assert.ok(!r.m.paths().includes("I/media_publish"), "a file Instagram couldn't read is never published");

// Buffer, faked: TikTok and YouTube Shorts.
{
  const chan = (service, o = {}) => ({ id: `ch-${service}`, name: "lastcomp", service, isDisconnected: false, isLocked: false, isQueuePaused: false, hasActiveMemberDevice: true, ...o }), both = [chan("tiktok"), chan("youtube"), chan("instagram")];
  const words = CAPTIONS.top({ set: "Evolving Skies" });
  const run = async ({ channels = both, create = (n) => ({ post: { id: `b${n}` } }), status = () => ({ status: "sent", externalLink: "https://v.test/1" }), upload = { id: "A", status: "ready" }, results = {}, last, lastType = "automatic", files = ["https://x.test/v.mp4", "https://x.test/clean.mp4"] } = {}) => {
    const slept = [], T = Date.parse("2026-12-29T16:00:00Z"), calls = [], kept = []; let n = 0;
    const f = async (url, init) => {
      const b = JSON.parse(init.body), q = b.query || "upload"; calls.push({ url, b, q, auth: init.headers.Authorization });
      if (q === "upload") return Response.json(upload);
      if (q.includes("createPost")) { const r = create(++n, b.variables.input); if (r === "drop") throw new Error("reset"); return Response.json(r.errors ? r : { data: { createPost: r } }); }
      if (q.includes("organizations")) return Response.json({ data: { account: { organizations: [{ id: "O" }] } } });
      if (q.includes("channels(")) return Response.json({ data: { channels } });
      if (q.includes("assets(")) return Response.json({ data: { assets: { edges: [{ node: { id: "A", status: "ready" } }] } } });
      if (q.includes("posts(")) return Response.json({ data: { posts: { edges: last ? [{ node: { sentAt: last, schedulingType: lastType } }] : [] } } });
      return Response.json({ data: { post: status(b.variables.id) } });
    };
    const r = await sendPost(makeBuffer("BKEY", { fetch: f, now: () => T, sleep: async (ms) => slept.push(ms) }).to, null, { slot: "video", files, caption: words, results }, async (x) => kept.push(structuredClone(x)));
    return { ...r, kept, calls, slept, made: calls.filter((c) => c.q.includes("createPost")).map((c) => c.b.variables.input) };
  };
  let v = await run();
  assert.deepEqual(v.wrong, []); assert.deepEqual(Object.keys(v.results), ["tiktok", "youtube"]); assert.deepEqual(v.made.map((m) => m.channelId), ["ch-tiktok", "ch-youtube"], "never the Instagram in Buffer, which has had it");
  assert.ok(v.made.every((m) => m.schedulingType === "automatic" && m.mode === "shareNow" && m.assets[0].video.id === "A")); assert.deepEqual(v.calls.filter((c) => c.q === "upload").map((c) => c.b.url), ["https://x.test/clean.mp4", "https://x.test/v.mp4"], "TikTok gets the copy without our name on it");
  assert.ok(v.calls.every((c) => c.auth === "Bearer BKEY" && !c.url.includes("BKEY")));
  assert.equal(v.made[1].metadata.youtube.title, "Top 5 most expensive Pokémon cards in Evolving Skies (UK prices)", "what somebody would type"); assert.equal(v.made[1].metadata.youtube.privacy, "public"); assert.match(v.made[1].text, /Not affiliated/);
  assert.equal(v.made[0].text, "Top 5 most expensive Pokémon cards in Evolving Skies (UK prices). By eBay UK sold median, last 30 days. Which one surprises you?\n\n#PokemonTCG #PokemonCards #PokemonCardsUK #EvolvingSkies #PokemonCollector", "the approved words, less the address");
  v = await run({ files: ["https://x.test/v.mp4"] }); assert.match(v.wrong[0], /TikTok: there is no copy/); assert.deepEqual(Object.keys(v.results), ["youtube"]);
  assert.ok(titleOf(`${"long ".repeat(40)}.`).length <= 100 && !/[<>]/.test(titleOf("a <b> c."))); assert.ok(wordsFor.tiktok(words).metadata.tiktok.isBrandOrganic);
  v = await run({ upload: { id: "A", status: "processing" } }); assert.deepEqual(v.wrong, []);
  v = await run({ upload: { id: "A", status: "failed" } }); assert.equal(v.made.length, 0); assert.deepEqual(v.results, {}, "both can be tried again");
  // Turned down, at once or later: said so, and may be tried again there alone.
  v = await run({ create: (n) => (n === 1 ? { message: "too long" } : { post: { id: "b" } }) }); assert.deepEqual(v.wrong, ["TikTok: too long"]); assert.deepEqual(Object.keys(v.results), ["youtube"]);
  v = await run({ status: (id) => (id === "b2" ? { status: "error", error: { message: "bad file" } } : { status: "sent" }) }); assert.deepEqual(v.wrong, ["YouTube Shorts: bad file. Look there before pressing Try again"]); assert.deepEqual(Object.keys(v.results), ["tiktok"]);
  // Never answered, an error of Buffer's own, or still going: it may be up, so never again by itself.
  for (const o of [{ create: () => "drop" }, { create: () => ({ __typename: "RestProxyError", message: "gateway" }) }, { create: () => ({ errors: [{ message: "oops", extensions: { code: "UNEXPECTED" } }] }) }, { status: () => ({ status: "sending" }) }]) {
    v = await run(o); assert.deepEqual(v.results, { tiktok: { unsure: true }, youtube: { unsure: true } }); assert.match(v.wrong[0], /may have gone up/);
    assert.deepEqual((await run({ results: v.results })).made, []);
  }
  v = await run({ create: () => ({ errors: [{ message: "Not authorized", extensions: { code: "UNAUTHORIZED" } }] }) }); assert.deepEqual(v.results, {});
  // One Short in 24 hours, to the second. TikTok goes either way.
  v = await run({ last: "2026-12-28T16:02:00Z" }); assert.deepEqual(v.wrong, []); assert.ok(v.slept.includes(150000));
  v = await run({ last: "2026-12-28T20:00:00Z" }); assert.match(v.wrong[0], /YouTube Shorts: .*24 hours/); assert.deepEqual(Object.keys(v.results), ["tiktok"]);
  // Buffer not posting Shorts for the free plan: a reminder on our phone, which is not a failure.
  const off = (n, i) => (i.schedulingType === "automatic" && i.channelId === "ch-youtube" ? { __typename: "InvalidInputError", message: "Automatic publishing to YouTube is not available on the Free plan right now. Use notification scheduling (Notify Me) instead, or upgrade your plan." } : { post: { id: `b${n}` } });
  v = await run({ create: off }); assert.deepEqual(v.wrong, []); assert.equal(v.made.length, 3, "asked to post it first, every time");
  assert.equal(v.results.youtube.reminder, true); assert.equal(v.results.youtube.id, "b3"); assert.equal(v.results.tiktok.reminder, undefined);
  assert.equal(v.made[2].schedulingType, "notification"); assert.equal(v.made[2].dueAt, "2026-12-29T16:02:00.000Z"); assert.equal(v.made[2].text, v.made[1].text);
  assert.deepEqual((await run({ create: off, results: v.results })).made, [], "one reminder, never two");
  v = await run({ create: off, channels: [chan("tiktok"), chan("youtube", { hasActiveMemberDevice: false })] }); assert.match(v.wrong[0], /no phone to remind/); assert.deepEqual(Object.keys(v.results), ["tiktok"]);
  v = await run({ create: off, status: (id) => (id === "b3" ? { status: "error", error: { message: "no device" } } : { status: "sent" }) }); assert.match(v.wrong[0], /no device/); assert.equal(v.results.youtube, undefined);
  v = await run({ last: "2026-12-29T10:00:00Z", lastType: "notification" }); assert.deepEqual(v.wrong, [], "a reminder isn't a Short Buffer posted");
  assert.equal(BUFFER_SLOT, "video"); assert.equal(keyWarning("2027-11-27"), null); assert.match(keyWarning("2027-11-28"), /2027-12-28/); assert.match(keyWarning("2028-01-01"), /BUFFER_API_KEY/);
  // Not connected, dropped off, or two of them: nothing is made there.
  v = await run({ channels: [chan("youtube"), chan("tiktok", { isDisconnected: true })] }); assert.match(v.wrong[0], /TikTok: it has lost its connection/); assert.deepEqual(v.made.map((m) => m.channelId), ["ch-youtube"]);
  assert.match((await run({ channels: [chan("youtube")] })).wrong[0], /no account is connected/);
  assert.equal((await run({ channels: [...both, chan("tiktok", { id: "x" })] })).made.length, 0);
  assert.ok([...Object.keys(makeMeta("x").to), ...Object.keys(makeBuffer("x").to)].every((k) => LABEL[k]));
}

// Telegram's address has the token in it, so an error may not.
await assert.rejects(makeTelegram("SECRET", 1, { fetch: async (u) => { throw new Error(u); } }).call("x", {}), (e) => !e.message.includes("SECRET"));

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8"), route = read("apps/public/app/api/social/telegram/route.js"), pub = read("scripts/publish-social.mjs");
assert.ok(route.indexOf("status: 503") < route.indexOf("hookSecret(key)") && route.indexOf("status: 401") < route.indexOf("request.json"), "refused before anything is read");
assert.match(pub, /status=eq\.approved&until_at=gt\./, "taken only while it is approved and in time");
assert.equal((pub.match(/sendPost\(/g) || []).length, 1); assert.ok(pub.indexOf("if (!mine) continue;") < pub.indexOf("sendPost({"));
assert.match(pub, /buffer && mine\.slot === BUFFER_SLOT && buffer\.to/, "only the countdown goes to TikTok and YouTube");
assert.match(read(".github/workflows/social-publish.yml"), /group: social-publish\n  cancel-in-progress: false/);
// GitHub's timer runs hours late, so Postgres starts the jobs (060) and a late timer changes nothing.
{ const day = read(".github/workflows/social-day.yml"), timer = read("supabase/migrations/060_job_timer.sql"), steps = day.split("      - ").slice(1);
  for (const s of steps.filter((x) => /npx playwright|track-sold\.mjs|--out posts/.test(x))) assert.match(s, /if: .*!inputs\.only_print && !steps\.day\.outputs\.made/, "a day already made is left alone");
  assert.match(timer, /social-publish\.yml', '\{"connect":"false"\}'/, "or Telegram says Connected every ten minutes");
  for (const f of ["market", "track-sold"]) assert.ok(timer.includes(`start_job('${f}.yml', '{"dry_run":"false"}')`), "its default is to only look");
  for (const [, f] of timer.matchAll(/start_job\('([\w-]+\.yml)'/g)) assert.match(read(`.github/workflows/${f}`), /workflow_dispatch:/);
  assert.ok(!/gh[pousr]_|github_pat_/.test(timer)); assert.match(timer, /revoke all on function private\.start_job/); }
for (const f of ["scripts/queue-social.mjs", "scripts/build-social-day.mjs"]) assert.ok(!/makeMeta|makeBuffer/.test(read(f)), `${f} can't post`);
{ const look = pub.slice(pub.indexOf('includes("--check")'), pub.indexOf('includes("--connect")')); assert.ok(look.includes("process.exit(0)") && !/sendPost|patch\(|say\(|\.to\b/.test(look), "a check only reads"); }
console.log("social queue: ok");

// The page the bio link opens: only posts that went out, each with its own cards.
{
  const { dailyFrom } = await import("../apps/public/lib/social/daily.js");
  const c = (q) => ({ q, name: q, number: "1", set: "S", lastPence: 999 }), row = (slot, status = "posted", o = {}) => ({ day: "2026-12-28", slot, status, files: ["https://x/1.jpg"], due_at: "2026-12-28T08:00:00Z", ...o });
  const days = [{ day: "2026-12-28", payload: { comp: c("a"), quiz: c("b"), top: { set: "Evolving Skies", cards: [c("d"), c("e")] }, moves: { up: [c("f")], down: [c("g")] } } }];
  const got = dailyFrom([row("comp"), row("quiz", "approved"), row("top", "posted", { due_at: "2026-12-28T11:00:00Z" }), row("video"), row("movers", "rejected"), row("answer")], days);
  if (got.map((x) => x.slot).join() !== "top,comp") throw new Error(`daily posts shown: ${got.map((x) => x.slot)}`);
  if (got[0].cards.map((x) => x.q).join() !== "d,e" || got[0].title !== "Top 5: Evolving Skies") throw new Error("the Top 5 lists its own cards");
  const reel = dailyFrom([row("guess", "posted", { files: ["https://x/1.mp4", "https://x/2.jpg"] }), row("guess", "posted", { files: ["https://x/1.mp4"] })], [{ day: "2026-12-28", payload: { guess: { ...c("h"), medianPence: 999, options: [1, 999, 3] } } }]);
  if (reel.length !== 1 || reel[0].picture !== "https://x/2.jpg" || !reel[0].tall || /999/.test(JSON.stringify(reel))) throw new Error("a Reel shows its first frame, and never its answer");
  // The quiz's answer is on the row beside it.
  if (/999|Pence/.test(JSON.stringify(got))) throw new Error("no price leaves with a daily post");
}
// The table lists the posts it will take, so a new one needs a migration, and until then it can't take the others down with it.
{
  const slots = read("supabase/migrations/064_explainers.sql").match(/slot in \(([^)]*)\)/)[1].match(/\w+/g), q = read("scripts/queue-social.mjs");
  assert.deepEqual(slots.sort(), Object.keys(NAMES).sort());
  assert.ok(q.indexOf('upsert("social_posts", [g]') > 0 && q.indexOf('upsert("social_posts", [g]') < q.indexOf('upsert("social_posts", [...rows'));
}

// The explainers: one a day, in order, each until it has been posted or turned down, then none.
{
  const { EXPLAINERS, explainerSet, nextExplainer } = await import("../tools/social/explainers.mjs"), ids = EXPLAINERS.map((e) => e.id), on = (n) => `2027-01-${String(n).padStart(2, "0")}`;
  const next = (statuses, day = on(statuses.length + 1), o = {}) => nextExplainer({ day, history: statuses.map(([, id], i) => ({ day: on(i + 1), payload: { explainer: id } })), rows: statuses.map(([status], i) => ({ day: on(i + 1), status, results: {}, ...o })) })?.id;
  assert.equal(new Set(ids).size, ids.length); assert.equal(next([]), ids[0]);
  for (const s of ["posted", "rejected", "posting"]) assert.equal(next([[s, ids[0]]]), ids[1]);
  for (const s of ["pending", "approved", "held", "failed"]) assert.equal(next([[s, ids[0]]]), ids[0], `${s}: it never went out, so it comes round again`);
  assert.equal(next([["failed", ids[0]]], undefined, { results: { instagram: { id: 1 } } }), ids[1], "it is on Instagram already");
  assert.equal(next([["posted", ids[0]]], on(1)), ids[0], "a day drawn again keeps its own");
  assert.equal(next(ids.map((id) => ["posted", id])), undefined, "and then they stop");
  assert.deepEqual(explainerSet(ids[2]).map(([n]) => n), [`7-explainer-3-${ids[2]}`]);
}
