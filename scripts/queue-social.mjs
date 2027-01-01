/**
 * Sends today's drawn posts to our Telegram chat to be approved, straight after
 * build-social-day.mjs. Publishes nothing: that needs a press, or auto mode.
 *
 *   node scripts/queue-social.mjs --out posts
 *   node scripts/queue-social.mjs --out posts --only quiz   # one post drawn again; the rest keep their approvals
 *   node scripts/queue-social.mjs --made        # only says whether today's are already made
 *
 * A post already going out or posted today is left alone. Anything else drawn
 * again starts from pending, because what was approved isn't what is there now.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { autoStops, isOn } from "../apps/public/lib/social/auto.js";
import { HOOK_URL, NAMES, buttons, hookSecret } from "../apps/public/lib/social/queue.js";
import { CONFIG } from "../tools/social/config.mjs";
import { addDays, londonDay, londonTime } from "../tools/social/pick.mjs";
import { BUFFER_SLOT, keyWarning } from "../tools/social/buffer.mjs";
import { makeTelegram } from "../tools/social/telegram.mjs";
import { makeRest } from "./lib/rest.mjs";

const i = process.argv.indexOf("--out"), out = i > 0 ? process.argv[i + 1] : "posts", E = process.env, o = process.argv.indexOf("--only"), only = o > 0 ? process.argv[o + 1] : null;
const url = (E.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, ""), key = E.SUPABASE_SERVICE_ROLE_KEY, token = E.AUDIT_TOKEN, chat = E.TELEGRAM_CHAT_ID;
if (process.argv.includes("--made")) {
  // Drawing a day again undoes its approvals, so a timer that goes off late must find it done.
  const day = londonDay(Date.now()), late = Date.now() >= londonTime(day, CONFIG.closes);
  const had = late ? [] : await makeRest(url, key).call(`social_posts?select=slot&day=eq.${day}&limit=1`).catch((err) => { if (!err.missing) throw err; return []; });
  if (late || had.length) { console.log(late ? "Too late today for anything to go out." : "Today's posts are already made."); if (E.GITHUB_OUTPUT) appendFileSync(E.GITHUB_OUTPUT, "made=true\n"); }
  process.exit(0);
}
const tg = makeTelegram(E.TELEGRAM_BOT_TOKEN, chat), BUCKET = "social-posts";
if (!tg?.ready || !token) { console.log("::notice::Telegram isn't connected yet, so nobody was asked to approve these."); process.exit(0); }
if (!existsSync(join(out, "day.json"))) { console.error("No day.json: nothing was built."); process.exit(1); }
const { call, upsert, patch } = makeRest(url, key), picked = JSON.parse(readFileSync(join(out, "day.json"))), { day } = picked;

let before;
try { before = await call(`social_posts?select=slot,status&day=eq.${day}`); }
catch (err) {
  if (!err.missing) throw err;
  console.log("::warning::social_posts doesn't exist yet: run supabase/migrations/059_social_posts.sql in Supabase. Nothing can be approved until then.");
  await tg.say("Today's posts are made, but I can't ask you about them until migration 059_social_posts.sql has been run in Supabase.");
  process.exit(0);
}
const gone = new Set(before.filter((r) => r.status === "posting" || r.status === "posted").map((r) => r.slot));

const LATER = { guess: "063_guess_the_price.sql", explainer: "064_explainers.sql", grades: "071_midday_posts.sql", budget: "071_midday_posts.sql", pair: "071_midday_posts.sql" }, MIDDAY = ["movers", "grades", "budget", "pair"];
const FILES = { answer: /^5-higher-or-lower-answer\.png$/, comp: /^1-/, top: /^2-/, movers: /^3-movers/, grades: /^3-grades/, budget: /^3-budget/, pair: /^3-pair/, video: /^4-.*\.mp4$/, guess: /^6-guess-(?:1-ask\.png|the-price\.mp4)$/, quiz: /^5-higher-or-lower\.png$/, explainer: /^7-/ };
const storage = (path, init) => fetch(`${url}/storage/v1/${path}`, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, ...init.headers }, signal: AbortSignal.timeout(120000) });
/** Instagram takes JPEG and nothing else. */
function asJpeg(file) {
  const to = file.replace(/\.png$/, ".jpg"), r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", file, "-q:v", "2", "-pix_fmt", "yuvj420p", to], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`couldn't make a JPEG of ${file}: ${r.stderr}`);
  return to;
}
async function put(file, rev, n) {
  const mp4 = file.endsWith(".mp4"), from = mp4 ? file : asJpeg(file), path = `${day}/${rev}/${n}.${mp4 ? "mp4" : "jpg"}`;
  const res = await storage(`object/${BUCKET}/${path}`, { method: "POST", headers: { "Content-Type": mp4 ? "video/mp4" : "image/jpeg", "x-upsert": "true" }, body: readFileSync(from) });
  if (!res.ok) throw new Error(`saving ${path}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  return `${url}/storage/v1/object/public/${BUCKET}/${path}`;
}

await tg.call("setWebhook", { url: HOOK_URL, secret_token: hookSecret(token), allowed_updates: ["message", "callback_query"] });

const names = readdirSync(out).sort(), rows = [], held = []; let unready = null;
for (const slot of Object.keys(NAMES)) {
  if (gone.has(slot) || (only && slot !== only)) continue;
  if (slot === "explainer" && !picked.explainer && !picked.held.explainer) continue; // each has had its turn
  if (MIDDAY.includes(slot) && !picked[slot === "movers" ? "moves" : slot] && !picked.held[slot]) continue; // one of these a day
  const mine = names.filter((f) => FILES[slot].test(f)).sort((a, b) => b.endsWith(".mp4") - a.endsWith(".mp4")), rev = randomBytes(6).toString("hex"), at = CONFIG.at[slot] || CONFIG.at.comp;
  const why = picked.held[slot] || (mine.length && picked.captions[slot] ? null : "it wasn't drawn");
  const files = []; if (!why) for (const [n, f] of mine.entries()) files.push(await put(join(out, f), rev, n + 1));
  const row = { day, slot, rev, status: why ? "held" : "pending", caption: picked.captions[slot] || "", files, why, due_at: new Date(londonTime(day, at)).toISOString(), until_at: new Date(londonTime(day, CONFIG.closes)).toISOString(), results: {}, decided_at: null, nudged_at: null, posted_at: null };
  (why ? held : rows).push(row);
}
// Until its migration has been run the table refuses one of these, and a refusal takes every row sent with it.
for (const g of [...rows, ...held].filter((r) => LATER[r.slot])) await upsert("social_posts", [g], "day,slot").catch((err) => {
  if (!/23514/.test(err.message)) throw err;
  if (rows.includes(g)) rows.splice(rows.indexOf(g), 1); else held.splice(held.indexOf(g), 1);
  unready = `${unready || ""}\nNot sent: ${NAMES[g.slot]}. It needs migration ${LATER[g.slot]} run in Supabase first.`;
});
// Auto mode (migration 066). Without it these columns aren't there and the switch reads as off.
const later = (err) => { if (!err.missing && !/PGRST204|42703/.test(err.message)) throw err; return null; };
let sw = await call("social_auto?select=*&id=eq.1").then(([s]) => s || null).catch(() => null), trouble = {};
// Drawing one again wipes what became of the last, and auto mode must never send one that was held or turned down.
for (const { slot, status } of before) if (["rejected", "failed", "held"].includes(status) && [...rows, ...held].some((r) => r.slot === slot)) {
  await patch(`social_posts?day=eq.${day}&slot=eq.${slot}${status === "held" ? "&trouble=is.null" : ""}`, { trouble: status }).catch(later);
}
if (isOn(sw)) try { for (const r of await call(`social_posts?select=slot,trouble&day=eq.${day}`)) trouble[r.slot] = r.trouble; } catch { sw = null; }
const alone = (row) => autoStops({ ...row, trouble: trouble[row.slot], shown_rev: row.rev, shown_at: new Date().toISOString() }, sw, { now: Date.now(), wake: londonTime(day, "07:00") });

// Saved before anybody is asked, or a quick press would find nothing there.
if (rows.length || held.length) await upsert("social_posts", [...rows, ...held], "day,slot");

const nice = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
await tg.say([`${nice}: ${rows.length} ${rows.length === 1 ? "post" : "posts"} to look at. ${isOn(sw) ? "AUTO MODE IS ON: each one goes out at its time unless you press Reject, except where it says it needs you. Send auto off to stop them all." : "Nothing goes out unless you approve it."}`,
  ...(E.META_PAGE_TOKEN ? [] : ["Instagram and Facebook aren't connected yet, so approving only marks a post for now."]),
  ...(unready ? [unready] : []),
  ...(E.BUFFER_API_KEY && keyWarning(day) ? [`\n${keyWarning(day)}`] : []),
  ...held.map((h) => `\nHeld: ${NAMES[h.slot]}. ${h.why}`)].join("\n"));
for (const row of rows) {
  const text = `${NAMES[row.slot]}, ${CONFIG.at[row.slot] || CONFIG.at.comp}${!isOn(sw) ? "" : alone(row) ? `\nNeeds your Approve: ${alone(row)}.` : "\nGoes out by itself unless you press Reject."}\n\n${row.caption}${E.BUFFER_API_KEY && row.slot === BUFFER_SLOT ? "\n\nAlso goes to YouTube Shorts, and to TikTok without our logo or address, which TikTok doesn't allow." : ""}`, reply_markup = buttons(token, chat, row);
  const reel = row.files[0].endsWith(".mp4");
  if (row.files.length > 1 && !reel) { await tg.send("sendMediaGroup", { media: row.files.map((media) => ({ type: "photo", media })) }); await tg.say(text, reply_markup); }
  else await tg.send(reel ? "sendVideo" : "sendPhoto", { [reel ? "video" : "photo"]: row.files[0], caption: text.slice(0, 1024), reply_markup, ...(reel && { width: 1080, height: 1920, supports_streaming: true }) });
  // Telegram has it. Auto mode only sends a drawing that got this far.
  await patch(`social_posts?day=eq.${day}&slot=eq.${row.slot}&rev=eq.${row.rev}`, { shown_rev: row.rev, shown_at: new Date().toISOString() }).catch(later);
}
console.log(`${rows.length} sent to be approved, ${held.length} held`);

// The files are only needed on the day. A fortnight is kept in case something has to be looked at.
try {
  const old = await call(`social_posts?select=files&day=lt.${addDays(day, -14)}&day=gte.${addDays(day, -30)}`), mark = `/public/${BUCKET}/`;
  const prefixes = old.flatMap((r) => r.files).filter((f) => f.includes(mark)).map((f) => f.split(mark)[1]);
  if (prefixes.length) await storage(`object/${BUCKET}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefixes }) });
} catch (err) { console.log(`Old pictures weren't cleared: ${err.message}`); }
