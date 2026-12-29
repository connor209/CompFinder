/**
 * Puts out the posts that have been approved and are due. Every ten minutes in
 * the day (Actions → Post what's approved). A post nobody approved is never
 * touched unless auto mode is on, and neither is another day's.
 *
 *   node scripts/publish-social.mjs             # what is due now, or in the next few minutes
 *   node scripts/publish-social.mjs --connect   # point Telegram's buttons at the site, and say who we'd post as
 *   node scripts/publish-social.mjs --check     # only reads: what Buffer has, and what TikTok and YouTube would be sent
 */
import { autoStops, chatMark, daysBack, isOn, wrongWith } from "../apps/public/lib/social/auto.js";
import { HOOK_URL, NAMES, buttons, clock, hookSecret } from "../apps/public/lib/social/queue.js";
import { BUFFER_SLOT, makeBuffer } from "../tools/social/buffer.mjs";
import { LABEL, altsFor, makeMeta, sendPost } from "../tools/social/meta.mjs";
import { londonDay, londonTime } from "../tools/social/pick.mjs";
import { makeTelegram } from "../tools/social/telegram.mjs";
import { makeRest } from "./lib/rest.mjs";

const E = process.env, token = E.AUDIT_TOKEN, chat = E.TELEGRAM_CHAT_ID, WAIT = 11 * 60000;
const tg = makeTelegram(E.TELEGRAM_BOT_TOKEN, chat), meta = E.META_PAGE_TOKEN ? makeMeta(E.META_PAGE_TOKEN) : null, buffer = E.BUFFER_API_KEY ? makeBuffer(E.BUFFER_API_KEY) : null;
const list = (names) => names.map((n) => LABEL[n]).join(", ").replace(/, ([^,]*)$/, " and $1");
// A message that won't send must never stop a post being recorded.
const say = async (text, markup) => { console.log(text); if (tg?.ready) await tg.say(text, markup).catch((e) => console.log(`::warning::${e.message}`)); };

const waitingFor = (results) => { const mine = Object.keys(results).filter((n) => results[n].reminder); return mine.length ? `\n${list(mine)} is waiting for you: Buffer has sent a reminder to your phone. Open it and publish the video there.` : ""; };

// The log is public, so no address of a post that isn't out.
if (process.argv.includes("--check")) {
  if (!buffer) { console.log("::error::BUFFER_API_KEY isn't saved."); process.exit(1); }
  const w = await buffer.who(), sure = async (type, input) => {
    const { __type: t } = await buffer.gql("query($n: String!) { __type(name: $n) { inputFields { name } } }", { n: type }), odd = Object.keys(input).filter((k) => !t?.inputFields?.some((f) => f.name === k));
    console.log(`${type}: ${t ? (odd.length ? `DOESN'T KNOW ${odd.join(", ")}` : "every field is known") : "not described"}`);
  };
  const [row] = await makeRest(E.NEXT_PUBLIC_SUPABASE_URL, E.SUPABASE_SERVICE_ROLE_KEY).call(`social_posts?select=day,status,caption,files&slot=eq.${BUFFER_SLOT}&status=neq.held&order=day.desc&limit=1`);
  const file = row?.files[0] && await fetch(row.files[0], { method: "HEAD" });
  console.log(`Latest video: ${row ? `${row.day}, ${row.status}, ${file?.headers.get("content-type")}, ${file?.headers.get("content-length")} bytes` : "none"}`);
  for (const n of ["tiktok", "youtube"]) {
    console.log(`${LABEL[n]}: ${JSON.stringify(w[n] ? { ...w[n], org: undefined } : "not connected")}`);
    if (!w[n] || !row) continue;
    const p = buffer.payload(n, w[n], "<the uploaded video>", row.caption); console.log(JSON.stringify(p, null, 2));
    await sure("CreatePostInput", p); await sure(n === "tiktok" ? "TikTokPostMetadataInput" : "YoutubePostMetadataInput", p.metadata[n]);
  }
  if (w.youtube) {
    await sure("CreatePostInput", buffer.reminder({}));
    for (const t of ["SchedulingType", "ShareMode"]) console.log(`${t}: ${(await buffer.gql("query($n: String!) { __type(name: $n) { enumValues { name } } }", { n: t })).__type?.enumValues?.map((v) => v.name).join(", ") || "not described"}`);
    const { edges } = (await buffer.gql("query($org: OrganizationId!, $id: ChannelId!) { posts(first: 5, input: { organizationId: $org, filter: { status: [sent], channelIds: [$id] }, sort: [{ field: dueAt, direction: desc }] }) { edges { node { sentAt schedulingType } } } }", { org: w.youtube.org, id: w.youtube.id })).posts;
    console.log(`Shorts sent: ${JSON.stringify(edges.map((e) => e.node))}`);
    console.log(w.youtube.hasActiveMemberDevice ? "Buffer has a phone to send reminders to." : "Buffer has NO phone to send reminders to.");
  }
  process.exit(0);
}

if (process.argv.includes("--connect")) {
  if (!tg) console.log("::notice::TELEGRAM_BOT_TOKEN isn't saved yet.");
  else {
    await tg.call("setWebhook", { url: HOOK_URL, secret_token: hookSecret(token), allowed_updates: ["message", "callback_query"] });
    if (tg.ready) await tg.say("Connected. Each day's posts will arrive here for you to approve.");
    else console.log("::notice::Telegram's buttons are connected. Now send your bot /start and it will tell you the chat ID to save as TELEGRAM_CHAT_ID.");
  }
  if (!meta) console.log("::notice::META_PAGE_TOKEN isn't saved yet, so nothing can be posted.");
  else { const w = await meta.who(); await say(`Ready to post to the Facebook Page ${w.pageName} and ${w.ig ? `Instagram @${w.igName}` : "NO Instagram: none is linked to that Page"}.`); }
  if (!buffer) console.log("::notice::BUFFER_API_KEY isn't saved yet, so videos won't go to TikTok or YouTube.");
  else try { const w = await buffer.who(), on = (n) => (w[n] ? `${LABEL[n]} as ${w[n].name}${w[n].isDisconnected ? " (it needs reconnecting in Buffer)" : ""}` : `NO ${LABEL[n]}: it isn't connected in Buffer`); await say(`Videos also go to ${on("tiktok")}, and to ${on("youtube")}.`); }
  catch (err) { await say(`Buffer: ${err.message}.`); }
}

const { call, patch } = makeRest(E.NEXT_PUBLIC_SUPABASE_URL, E.SUPABASE_SERVICE_ROLE_KEY), day = londonDay(Date.now());
let rows;
try { rows = await call(`social_posts?select=*&day=eq.${day}&order=due_at.asc,slot.asc`); }
catch (err) { if (!err.missing) throw err; console.log("::warning::Run supabase/migrations/059_social_posts.sql in Supabase first."); process.exit(0); }
const at = (r) => `social_posts?day=eq.${r.day}&slot=eq.${r.slot}&rev=eq.${r.rev}`;

// Auto mode. If the switch can't be read, or isn't there, it is off.
const readSwitch = () => call("social_auto?select=*&id=eq.1").then(([s]) => s || null).catch(() => null);
let auto = await readSwitch();
/** Switches it off and says so, or does nothing if it wasn't on. After this the run sends nothing by itself, saved or not. */
let stopped = false;
async function autoOff(why) {
  const was = isOn(auto) && !stopped; stopped = true;
  const off = await patch("social_auto?id=eq.1&is_on=is.true", { is_on: false, why, changed_at: new Date().toISOString() }).catch(() => null);
  if (off?.length) await say(`Auto mode has switched itself off. ${why}\nEvery post waits for your Approve again.`);
  else if (!off && was) await say(`Auto mode should be off, but that didn't save. ${why}\nSend auto off.`);
}
// The site doesn't hold our chat's ID, so this is how it knows "auto on" came from us. A new chat starts with it off.
if (auto && token && chat && auto.chat !== chatMark(token, chat)) {
  if (auto.chat) await autoOff("The Telegram chat or its key has changed.");
  await patch("social_auto?id=eq.1", { chat: chatMark(token, chat) }).catch((e) => console.log(`::warning::${e.message}`));
}
async function failed(r, why) {
  await patch(at(r), { status: "failed", why });
  await patch(at(r), { trouble: "failed" }).catch(() => {}); // kept if Try again works. No column before 066.
  await say(`${NAMES[r.slot]} didn't go out everywhere.\n${why}`, token && buttons(token, chat, { ...r, status: "failed" }));
  await autoOff(`${NAMES[r.slot]} went wrong.`);
}
/** Takes a post nobody has decided on, if auto mode may send it. Everything is read again first, because a press may just have landed. */
async function byItself(r) {
  if (stopped || !tg?.ready || !token) return null;
  const sw = await readSwitch();
  if (!isOn(sw)) return null;
  auto = sw;
  const since = await call(`social_posts?select=*&day=gte.${daysBack(day, 1)}&day=lte.${day}`), bad = since.find((x) => wrongWith(x));
  if (bad) { await autoOff(`${NAMES[bad.slot]} on ${bad.day} ${wrongWith(bad)}.`); return null; }
  const row = since.find((x) => x.day === r.day && x.slot === r.slot && x.rev === r.rev);
  const why = row ? autoStops(row, sw, { now: Date.now(), wake: londonTime(day, "07:00") }) : "it has been drawn again";
  if (why) { console.log(`${NAMES[r.slot]} not sent by itself: ${why}`); return null; }
  // A Reject between that look and this line leaves nothing here to take.
  return (await patch(`${at(r)}&status=eq.pending&decided_at=is.null&trouble=is.null&shown_rev=eq.${r.rev}&until_at=gt.${new Date().toISOString()}`, { status: "posting" }))[0];
}

// Runs never overlap, so a post still marked as going out was dropped by one that died.
for (const r of rows.filter((x) => x.status === "posting")) {
  const maybe = Object.entries(r.results || {}).filter(([, v]) => v.unsure).map(([k]) => LABEL[k]);
  await failed(r, `The job stopped part way.${maybe.length ? ` It may already be on ${maybe.join(" and ")}, so look there. I won't try it there again.` : ""}`);
}

const waiting = rows.filter((r) => r.status === "pending" && !r.nudged_at && Date.now() < Date.parse(r.until_at));
if (waiting.length && tg?.ready && Date.now() >= londonTime(day, "07:00")) {
  const mine = await patch(`social_posts?day=eq.${day}&status=eq.pending&nudged_at=is.null`, { nudged_at: new Date().toISOString() });
  const alone = (r) => autoStops(r, auto, { now: Date.now(), wake: londonTime(day, "07:00") }), going = mine.filter((r) => !alone(r)), yours = mine.filter(alone);
  if (mine.length && isOn(auto) && !stopped) await say([`Morning. Auto mode is on.${going.length ? " These go out by themselves unless you press Reject:" : ""}`, ...going.map((r) => `${clock(r.due_at)} ${NAMES[r.slot]}`),
    ...(yours.length ? ["\nThese need your Approve:", ...yours.map((r) => `${clock(r.due_at)} ${NAMES[r.slot]}: ${alone(r)}`)] : []), "\nSend auto off to stop them all."].join("\n"));
  else if (mine.length) await say(`Morning. ${mine.length} ${mine.length === 1 ? "post is" : "posts are"} waiting for you above. The first is due at 08:00.`);
}

const soon = rows.filter((r) => ["approved", "pending"].includes(r.status) && Date.parse(r.due_at) <= Date.now() + WAIT);
if (!meta) { if (rows.some((r) => r.status === "approved")) console.log("::notice::Posts are approved, but META_PAGE_TOKEN isn't saved yet."); process.exit(0); }
let who, saved, bad = 0;
// Never a reason not to post: without them the pictures go out as they always did.
const alts = async (row) => { saved ??= await call(`social_days?select=payload&day=eq.${day}`).then(([d]) => d?.payload || {}).catch(() => ({})); return altsFor(row, saved); };
for (const r of soon) {
  // GitHub starts jobs late, so one that is early waits and the post lands on time.
  const wait = Date.parse(r.due_at) - Date.now();
  if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
  // Taken only if it is still approved now, whatever it said when we looked.
  let [mine] = await patch(`${at(r)}&status=eq.approved&until_at=gt.${new Date().toISOString()}`, { status: "posting" });
  const alone = !mine && await byItself(r).catch((e) => { console.log(`::warning::Auto mode: ${e.message}`); return null; });
  mine ||= alone;
  if (!mine) continue;
  try {
    who ||= await meta.who();
    const { results, wrong } = await sendPost({ ...meta.to, ...(buffer && mine.slot === BUFFER_SLOT && buffer.to) }, who, { ...mine, alts: await alts(mine) }, (results) => patch(at(mine), { results }));
    if (wrong.length) { bad++; await failed({ ...mine, results }, wrong.join("\n")); }
    else { await patch(at(mine), { status: "posted", posted_at: new Date().toISOString(), why: null }); await say(`${alone ? "Auto mode posted" : "Posted"}: ${NAMES[mine.slot]}, on ${list(Object.keys(results).filter((n) => !results[n].reminder))}.${waitingFor(results)}${alone ? `${waitingFor(results) ? "\n" : " "}You hadn't approved or rejected it.` : ""}`); }
  } catch (err) { bad++; await failed(mine, err.message); }
}
console.log(`${soon.length} looked at, ${bad} with something wrong`);
