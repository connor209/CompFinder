/**
 * What an Approve or Reject button means, for the job that sends them and the
 * route that hears them. Pure: no network, no database.
 *
 * AUDIT_TOKEN is already on both sides, so both keys here are made from it and
 * nothing new has to be saved on Vercel. A button is signed with the chat it
 * was sent to and the drawing it was sent under. Either one different, no.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

/** The site's own address: any other one redirects, and Telegram doesn't follow. */
export const HOOK_URL = "https://www.lastcomp.co.uk/api/social/telegram";
export const NAMES = { answer: "Yesterday's answer", comp: "Comp of the Day", top: "Top 5", movers: "Movers", grades: "Raw, 9 or 10", budget: "What it buys", pair: "This or that", video: "Top 5 video", guess: "Guess the price", quiz: "Higher or Lower", explainer: "Explainer" };
export const mac = (key, text) => createHmac("sha256", key).update(text).digest("hex");
export const same = (a, b) => timingSafeEqual(createHmac("sha256", "lc").update(String(a)).digest(), createHmac("sha256", "lc").update(String(b)).digest());

/** Telegram sends this back with every press, which is how we know it was Telegram. */
export const hookSecret = (key) => mac(key, "social.telegram.hook");
const sign = (key, chat, body) => mac(key, `social.${chat}.${body}`).slice(0, 16);

/** What each press does: the states it may start from, and the one it ends in. */
export const ACTIONS = {
  ok: { from: ["pending", "rejected"], to: "approved" },
  no: { from: ["pending", "approved"], to: "rejected" },
  un: { from: ["approved", "rejected"], to: "pending" },
  re: { from: ["failed"], to: "approved" }
};

/** At most 64 bytes, which is Telegram's limit. */
export function press(key, chat, action, { day, slot, rev }) {
  const body = [action, day, slot, rev].join("|");
  return `${body}|${sign(key, chat, body)}`;
}
/** { action, day, slot, rev }, or null for anything we didn't make for this chat. */
export function readPress(key, chat, data) {
  const [action, day, slot, rev, sig, ...more] = String(data || "").split("|");
  if (!key || more.length || !Object.hasOwn(ACTIONS, action) || !Object.hasOwn(NAMES, slot) || !/^\d{4}-\d\d-\d\d$/.test(day || "") || !/^[0-9a-f]{12}$/.test(rev || "")) return null;
  return same(sig, sign(key, chat, [action, day, slot, rev].join("|"))) ? { action, day, slot, rev } : null;
}

export const clock = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));
/** The buttons under a post, for the state it is in. */
export function buttons(key, chat, row, now = Date.now()) {
  const b = (text, action) => ({ text, callback_data: press(key, chat, action, row) });
  const rows = {
    pending: [[b("Approve", "ok"), b("Reject", "no")]],
    approved: [[b(`Approved, ${Date.parse(row.due_at) > now ? `goes out ${clock(row.due_at)}` : "goes out within 15 minutes"}. Undo`, "un")]],
    rejected: [[b("Rejected. Undo", "un")]],
    failed: [[b("Try again", "re")]]
  };
  return { inline_keyboard: rows[row.status] || [] };
}
/** Why a press changed nothing. */
export const refusal = (row, rev) => !row || row.rev !== rev ? "This post has been replaced by a newer one."
  : row.status === "posted" ? "This one has already been posted." : row.status === "posting" ? "This one is being posted right now."
    : Date.parse(row.until_at) <= Date.now() ? "Too late: this one was for another day." : "Nothing changed. It was already like that.";
