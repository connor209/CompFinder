/**
 * Where the Approve and Reject buttons land. Telegram calls this, nobody else:
 * a call without our secret is refused, and with no AUDIT_TOKEN set they all are.
 * Approving only marks the post. scripts/publish-social.mjs is what posts it.
 * It also hears "auto", "auto on" and "auto off" (lib/social/auto.js).
 */
import { NextResponse } from "next/server";
import { answerAuto, autoWord, readOnPress } from "../../../../lib/social/auto.js";
import { ACTIONS, buttons, hookSecret, readPress, refusal, same } from "../../../../lib/social/queue.js";
import { createServiceClient } from "../../../../lib/supabase.js";

export const dynamic = "force-dynamic";
// Telegram takes one instruction back as the answer, so no bot token is needed here.
const tell = (method, body) => NextResponse.json({ method, ...body });

/** The auto mode switch. Every call throws rather than guessing. */
function autoStore() {
  const db = createServiceClient(), got = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message), { missing: /PGRST205|42P01/.test(error.code || "") }); return data; };
  return {
    read: async () => got(await db.from("social_auto").select("*").eq("id", 1).maybeSingle()),
    posts: async (from) => got(await db.from("social_posts").select("day,slot,status,results,trouble").gte("day", from)),
    set: async (is_on, { before }) => {
      let q = db.from("social_auto").update({ is_on, why: null, changed_at: new Date().toISOString() }).eq("id", 1);
      if (before) q = q.eq("is_on", false).lt("changed_at", new Date(before).toISOString());
      return got(await q.select("id")).length > 0;
    }
  };
}
/** An answer whatever happens: silence after "auto off" would be read as done. */
const aboutAuto = async (...args) => {
  try { return await answerAuto(autoStore(), process.env.AUDIT_TOKEN, ...args); }
  catch (err) { console.error("auto mode failed", err?.message || err); return { text: "That didn't work, so nothing has changed. Send it again." }; }
};

export async function POST(request) {
  const key = process.env.AUDIT_TOKEN || "";
  if (!key) return NextResponse.json({ ok: false }, { status: 503 });
  if (!same(request.headers.get("x-telegram-bot-api-secret-token") || "", hookSecret(key))) return NextResponse.json({ ok: false }, { status: 401 });
  const update = await request.json().catch(() => null), said = update?.message, q = update?.callback_query;

  // Knowing the number gets nobody in: buttons only ever go to the chat saved in GitHub.
  if (said?.chat?.id && /^\/(start|id)\b/.test(said.text || "")) return tell("sendMessage", { chat_id: said.chat.id, text: `This chat's ID is ${said.chat.id}\n\nSave it in GitHub as the secret TELEGRAM_CHAT_ID.` });
  const word = said?.chat?.id ? autoWord(said.text) : null;
  if (word) {
    const { text, button } = await aboutAuto(said.chat.id, word, Date.now());
    return tell("sendMessage", { chat_id: said.chat.id, text, ...(button && { reply_markup: { inline_keyboard: [[button]] } }) });
  }
  if (!q) return NextResponse.json({ ok: true });

  const say = (text) => tell("answerCallbackQuery", { callback_query_id: q.id, text, show_alert: true });
  const chat = q.message?.chat?.id;
  if (/^auto\|/.test(q.data || "")) {
    const made = readOnPress(key, chat, q.data, Date.now());
    if (!made) return say("That button has run out. Send auto on again.");
    // Written over the question, so the button goes with it.
    return tell("editMessageText", { chat_id: chat, message_id: q.message.message_id, text: (await aboutAuto(chat, "confirm", Date.now(), made)).text });
  }
  const p = readPress(key, chat, q.data);
  if (!p) return say("That button isn't one I know.");
  try {
    const db = createServiceClient(), now = new Date().toISOString(), { from, to } = ACTIONS[p.action];
    const { data, error } = await db.from("social_posts").update({ status: to, decided_at: now })
      .eq("day", p.day).eq("slot", p.slot).eq("rev", p.rev).in("status", from).gt("until_at", now).select("day,slot,rev,status,due_at");
    if (error) throw error;
    if (data.length) return tell("editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id, reply_markup: buttons(key, chat, data[0]) });
    const { data: row, error: e2 } = await db.from("social_posts").select("rev,status,until_at").eq("day", p.day).eq("slot", p.slot).maybeSingle();
    if (e2) throw e2;
    return say(refusal(row, p.rev));
  } catch (err) {
    console.error("social approval failed", err?.message || err);
    return say("That didn't save. Press it again.");
  }
}
