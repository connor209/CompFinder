/**
 * Auto mode: a daily post nobody has decided on by its time goes out without a
 * press. OFF unless the switch (migration 066) can be read and says on. The
 * rules, and the answers to "auto", "auto on" and "auto off". No network here:
 * the route and scripts/publish-social.mjs bring the rows.
 */
import { NAMES, clock, mac, same } from "./queue.js";

export const DAYS = 7, NOTICE = 30 * 60000, ASK_FOR = 10 * 60000;
const DAY = 86400000, londonDay = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
export const daysBack = (today, n) => new Date(Date.parse(`${today}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);
const nice = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Anything but a plain yes with a date on it is off. */
export const isOn = (s) => s?.is_on === true && Date.parse(s.changed_at) > 0;
/** Our chat, as the switch knows it. The jobs save it, since only they hold the chat's ID. */
export const chatMark = (key, chat) => mac(key, `social.auto.chat.${chat}`);

/** On a platform but we were never told so. */
const unsure = (r) => Object.values(r.results || {}).some((v) => !v?.id);
/** What has gone wrong with a post, in words, or null. `sending`: one may really be going out now. */
export function wrongWith(r, { sending = false } = {}) {
  if (r.status === "posting") return sending ? null : "was left part way";
  if (r.status === "failed" || r.trouble === "failed") return "failed";
  if (unsure(r)) return "may or may not have gone up somewhere";
  return null;
}

/** Were the last seven full days clean? { ok, why: [one line a problem] }. Anything missing is a no. */
export function cleanWeek(rows, today) {
  if (!Array.isArray(rows)) return { ok: false, why: ["I couldn't read the last seven days."] };
  const why = [];
  for (let i = DAYS; i > 0; i--) {
    const day = daysBack(today, i), mine = rows.filter((r) => r.day === day), bad = [];
    for (const r of mine) {
      const w = wrongWith(r) || (r.status === "rejected" || r.trouble === "rejected" ? "was rejected"
        : r.status === "approved" ? "was approved and never went out"
          : r.status === "posted" && !Object.keys(r.results || {}).length ? "has no record of where it went"
            : ["posted", "pending", "held"].includes(r.status) ? null : "is in a state I don't know");
      if (w) bad.push(`${NAMES[r.slot] || r.slot} ${w}`);
    }
    if (!mine.length) bad.push("no posts were made");
    else if (!bad.length && !mine.some((r) => r.status === "posted")) bad.push("nothing went out");
    if (bad.length) why.push(`${nice(day)}: ${bad.join(", ")}.`);
  }
  return { ok: !why.length, why };
}

/** Words that promise somebody a reply. Only we can keep that promise. */
export const PROMISES = /\b(?:we(?:'|’)?ll|we will)\s+(?:reply|answer)\b/i;
/**
 * Why auto mode won't send this post, or null when it will. `wake` is 07:00
 * that day: a message sent at two in the morning gives nobody time to say no.
 */
export function autoStops(row, sw, { now, wake }) {
  const due = Date.parse(row?.due_at), shown = Date.parse(row?.shown_at);
  if (!isOn(sw)) return "auto mode is off";
  if (row.status !== "pending") return "it isn't waiting to be decided";
  if (row.decided_at) return "you pressed something on it and undid it, so it's yours to decide";
  if (row.why || row.trouble) return `it was ${row.trouble || "held"} earlier`;
  if (!row.files?.length || !row.caption) return "its picture or its words are missing";
  if (PROMISES.test(row.caption)) return "it promises people a reply from you";
  if (!row.rev || row.shown_rev !== row.rev || !(shown > 0)) return "this drawing wasn't shown to you in Telegram";
  if (!(due > 0) || !(Math.max(shown, wake) + NOTICE <= due)) return "you had less than half an hour to look at it";
  if (Date.parse(sw.changed_at) > due) return "its time had passed before auto mode was switched on";
  if (!(Date.parse(row.until_at) > now)) return "it's too late in the day";
  return null;
}

/** "on", "off", "status", or null when the message isn't about auto mode. If in doubt, off beats on. */
export function autoWord(text) {
  const said = String(text || "").trim();
  if (/\bauto\b/i.test(said) && /\b(?:off|stop)\b/i.test(said)) return "off";
  return /^\/?auto(?:@\w+)?(?:\s+mode)?\s+on[.!]?$/i.test(said) ? "on" : /^\/?auto\b/i.test(said) ? "status" : null;
}

const signOn = (key, chat, at) => mac(key, `social.auto.on.${chat}.${at}`).slice(0, 16);
export const onPress = (key, chat, now) => { const at = now.toString(36); return `auto|${at}|${signOn(key, chat, at)}`; };
/** When the button was made, or null if we didn't make it for this chat in the last ten minutes. */
export function readOnPress(key, chat, data, now) {
  const [word, at, sig, ...more] = String(data || "").split("|");
  if (!key || word !== "auto" || more.length || !/^[0-9a-z]{8,9}$/.test(at || "") || !same(sig, signOn(key, chat, at))) return null;
  const made = parseInt(at, 36);
  return made <= now && now - made <= ASK_FOR ? made : null;
}

export const NOT_SET_UP = "Auto mode isn't set up for this chat. If this is where the daily posts arrive, run migration 066_auto_posts.sql in Supabase, then wait for the posting job, which runs every ten minutes from about 7am to 10pm.";
/**
 * The answer to one message or press: { text, button? }.
 * `store`: read() the switch, posts(from) since a day, set(is_on, { before })
 * true only if a row changed, `before` meaning only if untouched since then.
 */
export async function answerAuto(store, key, chat, word, now, made) {
  let sw;
  try { sw = await store.read(); } catch (err) { return { text: err.missing ? NOT_SET_UP : "I couldn't read the switch, so nothing has changed. Send that again." }; }
  if (!key || !sw?.chat || !same(sw.chat, chatMark(key, chat))) return { text: NOT_SET_UP };
  const on = isOn(sw);
  if (word === "off") {
    const saved = await store.set(false, {}).catch(() => false);
    return { text: saved ? "Auto mode is off. Nothing goes out now unless you press Approve." : "That didn't save, so auto mode may still be on. Send auto off again, and press Reject on anything you don't want to go out." };
  }
  if (word === "on" && on) return { text: "Auto mode is already on. Send auto off to stop it." };
  const today = londonDay(now), rows = await store.posts(daysBack(today, DAYS)).catch(() => null), week = cleanWeek(rows, today);
  // One that has already gone wrong today would only switch it straight off again.
  for (const r of rows || []) if (r.day === today && wrongWith(r, { sending: true })) { week.ok = false; week.why.push(`Today: ${NAMES[r.slot] || r.slot} ${wrongWith(r)}.`); }
  const needs = `It needs ${DAYS} full days in a row with posts out and nothing failed, unsure or rejected.\n\n${week.why.join("\n")}`;
  if (word === "status") return { text: on ? `Auto mode is on, since ${nice(londonDay(Date.parse(sw.changed_at)))} at ${clock(sw.changed_at)}. A post you haven't approved or rejected goes out at its time. Send auto off to stop it.`
    : `Auto mode is off. Every post waits for your Approve.${sw.why ? `\nIt switched itself off: ${sw.why}` : ""}\n\n${week.ok ? `The last ${DAYS} days were clean, so you can send auto on.` : `It can't be switched on yet. ${needs}`}` };
  if (!week.ok) return { text: `Auto mode stays off. ${needs}` };
  if (word === "on") return { text: `The last ${DAYS} days were clean.\n\nWith auto mode on, a post due from now on goes out at its time if you haven't pressed anything. Reject always stops one. A held post never goes, and neither does one that promises people a reply. It switches itself off if a post goes wrong.\n\nTurn it on? The button works for ten minutes.`, button: { text: "Yes, turn auto mode on", callback_data: onPress(key, chat, now) } };
  // The press. Only if nobody has touched the switch since the button was made.
  const saved = word === "confirm" && made ? await store.set(true, { before: made }).catch(() => null) : false;
  return { text: saved ? "Auto mode is on. A post due from now on goes out at its time unless you press Reject. Send auto off to stop it."
    : saved === null ? "That didn't save. Send auto to see whether it's on." : "Nothing changed: the switch has been used since that button was sent. Send auto on again if you still want it." };
}
