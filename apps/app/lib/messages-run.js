/**
 * Moves buyers' messages from eBay to Telegram, and replies back. Migration
 * 062's three tables are only named here.
 *
 * Nothing reaches a buyer except a press of Send, and each draft can be claimed
 * once, so two people or a double tap can't send it twice. A send eBay never
 * confirmed is looked for in the conversation, and never tried again by itself.
 */
import { randomBytes } from "node:crypto";
import { MAX_REPLY } from "./ebay-messages.js";
import { MESSAGES_URL, QUICK, buyerFrom, cleanQuick, clock, compose, draftButtons, matchOrders, messageButtons, openUrl, plain, readPress, same } from "./messages.js";

const DAY = 86_400_000, STALE = 120_000, KEEP = 90 * DAY, PAIR = 15 * 60_000, LOUD = 5;
const iso = (t) => new Date(t).toISOString();
const must = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message), { code: error.code }); return data; };
export const isMissing = (e) => e?.code === "42P01" || e?.code === "PGRST205" || /message_links.*(does not exist|schema cache)|schema cache.*message_links/i.test(e?.message || "");

/** The bot. Its address has the token in it, so an error never carries the address. */
export function makeBot(token, { fetch: get = fetch } = {}) {
  return async function call(method, body = {}) {
    let why = "no answer";
    for (let i = 0; i < 3; i++) {
      let res, j;
      try {
        res = await get(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
        j = await res.json();
      } catch { res = null; }
      if (j?.ok) return j.result;
      if (j) {
        why = j.description || `HTTP ${res.status}`;
        if (res.status !== 429 && res.status < 500) break;
        if (j.parameters?.retry_after > 10) break;
      }
      await new Promise((r) => setTimeout(r, (j?.parameters?.retry_after || 1) * 1000));
    }
    throw new Error(`Telegram: ${why}`);
  };
}

export const linkBy = async (db, col, value) => (value ? must(await db.from("message_links").select("*").eq(col, value).limit(1))[0] || null : null);
const patchLink = (db, l, v) => db.from("message_links").update(v).eq("user_id", l.user_id);
const say = (bot, l, text, extra = {}) => bot("sendMessage", { chat_id: l.chat_id, text, link_preview_options: { is_disabled: true }, ...extra });

/* ---------- from eBay to Telegram ---------- */

/**
 * One look. `ctx`: { db, bot, ebay, me, orders(days), listing(id), skus(lineIds), packed(orderId), now }
 * Returns counts only.
 */
export async function check(ctx, link) {
  const { db, bot, ebay, me } = ctx, now = ctx.now || Date.now(), started = Date.parse(link.started_at);
  if (!me) throw new Error("I don't know our eBay username. Disconnect and connect eBay in Settings.");
  const convs = await ebay.recent(iso(Math.max(started, now - 2 * DAY)));
  const live = convs.filter((c) => c.latestMessage && c.conversationType !== "FROM_EBAY");
  const latest = live.map((c) => key(c, c.latestMessage));
  const seen = new Map();
  for (let i = 0; i < latest.length; i += 100) for (const r of must(await db.from("ebay_messages").select("message_id,tg_ids,claimed_at").eq("user_id", link.user_id).in("message_id", latest.slice(i, i + 100)))) seen.set(r.message_id, r);

  const open = new Set(must(await db.from("ebay_messages").select("conversation_id").eq("user_id", link.user_id).is("answered_at", null).limit(1000)).map((r) => r.conversation_id));

  let passed = 0, failed = 0, why = null;
  const cache = {}, orders = (d) => (cache[d] ||= ctx.orders(d));
  for (const c of live.sort((a, b) => Date.parse(a.latestMessage.createdDate) - Date.parse(b.latestMessage.createdDate))) {
    const m = c.latestMessage, at = Date.parse(m.createdDate);
    if (same(m.senderUsername, me)) { if (open.has(String(c.conversationId))) await answered(ctx, link, String(c.conversationId), { at, by: "", before: at }); continue; }
    if (!(at > started) || !waiting(seen.get(key(c, m)), now)) continue;
    if (passed + failed >= 15) break; // the next look has the rest
    try { passed += await passOn({ ...ctx, orders, now }, link, c, started); }
    catch (e) { failed++; why = e.message; }
  }
  if (failed) throw new Error(why);
  await db.from("ebay_messages").delete().eq("user_id", link.user_id).lt("received_at", iso(now - KEEP));
  return { conversations: live.length, passed };
}
const key = (c, m) => String(m.messageId || `${c.conversationId}@${m.createdDate}`);
/** Not passed on yet, and nobody is passing it on right now. */
const waiting = (row, now) => !row || (!row.tg_ids?.length && now - Date.parse(row.claimed_at) > STALE);

async function passOn(ctx, link, c, started) {
  const { db, bot, ebay, me, now } = ctx, conv = String(c.conversationId);
  const all = new Map([[key(c, c.latestMessage), c.latestMessage]]);
  for (const m of await ebay.messages(conv)) all.set(key(c, m), m);
  const thread = [...all.entries()].sort((a, b) => Date.parse(a[1].createdDate) - Date.parse(b[1].createdDate));
  const theirs = thread.filter(([, m]) => !same(m.senderUsername, me) && Date.parse(m.createdDate) > started);
  const had = new Map(must(await db.from("ebay_messages").select("message_id,tg_ids,claimed_at").eq("user_id", link.user_id).in("message_id", theirs.map(([k]) => k))).map((r) => [r.message_id, r]));

  // Claim each one, so two looks at once can't both send it.
  const mine = [];
  for (const [k, m] of theirs) {
    const old = had.get(k);
    if (!waiting(old, now)) continue;
    if (old) {
      const got = must(await db.from("ebay_messages").update({ claimed_at: iso(now) }).eq("user_id", link.user_id).eq("message_id", k).eq("claimed_at", old.claimed_at).select("id"));
      if (got.length) mine.push({ id: got[0].id, m });
    } else {
      const { data, error } = await db.from("ebay_messages").insert({ user_id: link.user_id, message_id: k, conversation_id: conv, received_at: m.createdDate, claimed_at: iso(now) }).select("id");
      if (error?.code === "23505") continue;
      if (error) throw new Error(error.message);
      mine.push({ id: data[0].id, m });
    }
  }
  if (!mine.length) return 0;
  const ids = mine.map((x) => x.id), row = ids.at(-1), messages = mine.map((x) => x.m), buyer = messages.at(-1).senderUsername || "Somebody";
  try {
    const itemId = c.referenceType === "LISTING" && c.referenceId ? String(c.referenceId) : null;
    const first = thread.findIndex(([, m]) => m === messages[0]);
    const before = thread.slice(0, Math.max(0, first)).map(([, m]) => m).filter((m) => same(m.senderUsername, me)).at(-1);
    let match = null;
    try {
      match = matchOrders(await ctx.orders(30), buyer, itemId);
      if (!match.main || (itemId && match.how !== "item")) match = matchOrders(await ctx.orders(90), buyer, itemId);
    } catch { match = null; }
    // The extras. Any of these missing is left out rather than guessed.
    const extra = async (f, none) => { try { return await f(); } catch { return none; } }, o = match?.main;
    const [listing, skus, packed, tracking] = await Promise.all([
      extra(() => (itemId ? ctx.listing(itemId) : null), null), extra(() => (o ? ctx.skus((o.lineItems || []).map((l) => String(l.lineItemId))) : null), null),
      extra(() => (o ? ctx.packed(String(o.orderId)) : null), null), extra(() => (o?.orderFulfillmentStatus && o.orderFulfillmentStatus !== "NOT_STARTED" ? ebay.tracking(o.orderId) : []), [])
    ]);
    const url = openUrl(match, itemId);
    const sent = await say(bot, link, compose({ buyer, messages, before, itemId, listing, match, skus, packed, tracking }), { reply_markup: messageButtons(row, link.quick || [], url) });
    const tg = [sent.message_id];
    must(await db.from("ebay_messages").update({ tg_ids: tg }).in("id", ids).select("id"));
    // Pictures after, each hung off the message. Telegram fetches them; one it can't is said, not skipped.
    let lost = 0;
    for (const p of messages.flatMap((m) => m.messageMedia || []).slice(0, 10)) {
      const image = p.mediaType === "IMAGE", ok = /^https:\/\//.test(p.mediaUrl || "") && await extra(() => bot(image ? "sendPhoto" : "sendDocument", { chat_id: link.chat_id, [image ? "photo" : "document"]: p.mediaUrl, caption: `✉️ ${buyer}`, reply_parameters: { message_id: sent.message_id } }), null);
      if (ok) tg.push(ok.message_id); else lost++;
    }
    if (tg.length > 1) await db.from("ebay_messages").update({ tg_ids: tg }).in("id", ids);
    if (lost) await extra(() => say(bot, link, `${lost === 1 ? "One attachment" : `${lost} attachments`} wouldn't come across. See it on eBay.`, { reply_parameters: { message_id: sent.message_id }, reply_markup: { inline_keyboard: [[{ text: "Open eBay messages", url: MESSAGES_URL }]] } }));
    return 1;
  } catch (e) {
    // Let go of them if nothing was sent, so the next look tries again at once.
    await db.from("ebay_messages").update({ claimed_at: iso(0) }).in("id", ids).eq("tg_ids", "{}");
    throw e;
  }
}

/** Mark a conversation's messages as answered, here and under each one in Telegram. */
async function answered({ db, bot }, link, conv, { at, by, before }) {
  const rows = must(await db.from("ebay_messages").update({ answered_at: iso(at), answered_by: by }).eq("user_id", link.user_id).eq("conversation_id", conv).is("answered_at", null).lt("received_at", iso(before)).select("id,tg_ids"));
  for (const tg of new Set(rows.map((r) => r.tg_ids?.[0]).filter(Boolean)))
    await bot("editMessageReplyMarkup", { chat_id: link.chat_id, message_id: Number(tg), reply_markup: messageButtons(0, [], MESSAGES_URL, { at, by }) }).catch(() => {});
}

/** A look with its result written down. Five bad ones in a row are said out loud, once. */
export async function checkAndNote(ctx, link) {
  try {
    const r = await check(ctx, link);
    await patchLink(ctx.db, link, { checked_at: iso(Date.now()), fails: 0, last_error: null });
    if (link.fails >= LOUD) await say(ctx.bot, link, "Reading eBay messages again. Anything that came in meanwhile has been passed on.").catch(() => {});
    return { ok: true, ...r };
  } catch (e) {
    const fails = (link.fails || 0) + 1;
    await patchLink(ctx.db, link, { fails, last_error: e.message });
    if (fails === LOUD) await say(ctx.bot, link, `⚠️ I can't pass on eBay messages right now, so check eBay itself.\n\n${e.message}`).catch(() => {});
    return { ok: false, error: e.message };
  }
}

/* ---------- from Telegram to eBay ---------- */

/** `ctx`: { db, bot, ebay() } — eBay is only asked for when something is being sent. */
export async function hear(ctx, link, update) {
  const { db, bot } = ctx, m = update?.message, q = update?.callback_query;
  if (q) return pressed(ctx, link, q);
  if (!m?.chat?.id) return;
  const here = Number(m.chat.id), text = (m.text || "").trim();

  const code = /^\/start(?:@\w+)?\s+([\w-]{16,64})$/.exec(text)?.[1];
  if (code) {
    // Used once: whoever takes the code is the chat it lets in.
    const got = must(await db.from("message_links").update({ chat_id: here, pair_code: null, pair_until: null }).eq("user_id", link.user_id).eq("pair_code", code).gt("pair_until", iso(Date.now())).select("user_id"));
    await bot("sendMessage", { chat_id: here, text: got.length
      ? `Connected. New eBay messages will come here with the order they're about.\n\nReply to one to answer it. You'll see your reply first, and nothing goes to the buyer until you press Send.${here < 0 ? "\n\nThis is a group, so everyone in it can see buyers' details and answer them." : ""}`
      : "That link has run out. Make a new one in CompFinder's Settings." });
    return;
  }
  if (!link.chat_id || here !== Number(link.chat_id)) return; // nobody else gets an answer
  if (m.migrate_to_chat_id) { await patchLink(db, link, { chat_id: m.migrate_to_chat_id }); return; }

  const to = m.reply_to_message;
  if (!to) {
    if (here > 0 && !m.pinned_message) await say(bot, link, "Reply to the buyer's message itself (hold it, then Reply), so I know who it's for.");
    return;
  }
  let row = must(await db.from("ebay_messages").select("id,conversation_id,answered_at,answered_by").eq("user_id", link.user_id).contains("tg_ids", [to.message_id]).order("id", { ascending: false }).limit(1))[0];
  let buyer = buyerFrom(to.text || to.caption), old = null;
  if (!row) {
    // A reply to one of our previews rewrites it.
    old = must(await db.from("message_replies").select("*").eq("user_id", link.user_id).eq("tg_id", to.message_id).limit(1))[0];
    if (old) { buyer = old.buyer; row = must(await db.from("ebay_messages").select("id,conversation_id,answered_at,answered_by").eq("id", old.message_row).limit(1))[0]; }
  }
  if (!row) { if (to.from?.is_bot) await say(bot, link, "I can't tell which buyer that was for. Nothing was sent."); return; }
  if (!text) { await say(bot, link, "I can only send words. Send pictures from eBay itself.", { reply_parameters: { message_id: m.message_id } }); return; }
  if (old && must(await db.from("message_replies").update({ status: "cancelled", body: null, buyer: null }).eq("id", old.id).eq("status", "draft").select("id")).length)
    await bot("editMessageText", { chat_id: link.chat_id, message_id: to.message_id, text: "Replaced by your new wording below." }).catch(() => {});
  await draft(ctx, link, row, { text, buyer, by: m.from?.first_name || "", from: m.message_id });
}

async function draft({ db, bot }, link, row, { text, buyer, by, from = null }) {
  if (text.length > MAX_REPLY) { await say(bot, link, `That's ${text.length.toLocaleString("en-GB")} characters and eBay allows ${MAX_REPLY.toLocaleString("en-GB")}. Nothing was sent.`); return; }
  const { data, error } = await db.from("message_replies").insert({ user_id: link.user_id, message_row: row.id, conversation_id: row.conversation_id, from_msg: from, buyer, body: text, by_name: by }).select("id");
  if (error?.code === "23505") return; // Telegram told us twice
  if (error) throw new Error(error.message);
  const note = row.answered_at ? `\n\n⚠️ Already answered ${row.answered_by ? `by ${row.answered_by}` : "on eBay"} at ${clock(row.answered_at)}.` : "";
  const sent = await say(bot, link, `${head("Not sent yet. To", buyer)}\n\n${text}${note}`, { reply_markup: draftButtons(data[0].id), ...(from && { reply_parameters: { message_id: from } }) });
  await db.from("message_replies").update({ tg_id: sent.message_id }).eq("id", data[0].id);
}
const head = (words, buyer) => `${words} ${buyer || "the buyer"}:`;

async function pressed(ctx, link, q) {
  const { db, bot } = ctx, p = readPress(q.data), tell = (text) => bot("answerCallbackQuery", { callback_query_id: q.id, ...(text && { text, show_alert: true }) }).catch(() => {});
  if (!link.chat_id || Number(q.message?.chat?.id) !== Number(link.chat_id)) return tell("That button isn't for this chat.");
  if (!p) return tell();
  if (p.action === "q") {
    const quick = (link.quick || [])[p.n], row = must(await db.from("ebay_messages").select("id,conversation_id,answered_at,answered_by").eq("user_id", link.user_id).eq("id", p.id).limit(1))[0];
    await tell(quick && row ? null : "That one has gone. Reply to the message instead.");
    if (quick && row) await draft(ctx, link, row, { text: quick.text, buyer: buyerFrom(q.message.text), by: q.from?.first_name || "" });
    return;
  }
  const mine = must(await db.from("message_replies").select("*").eq("user_id", link.user_id).eq("id", p.id).limit(1))[0];
  const edit = (text, reply_markup) => bot("editMessageText", { chat_id: link.chat_id, message_id: q.message.message_id, text: text.slice(0, 4096), link_preview_options: { is_disabled: true }, ...(reply_markup && { reply_markup }) }).catch(() => {});
  if (mine?.status !== "draft") return tell({ sending: "This is being sent. If nothing changes in a minute, look on eBay before trying again.", sent: "This one has been sent.", unknown: "eBay never confirmed this one. Look on eBay before trying again.", cancelled: "This one was cancelled. Nothing was sent." }[mine?.status] || "That one has gone. Nothing was sent.");
  const claim = async (status) => must(await db.from("message_replies").update({ status }).eq("id", mine.id).eq("status", "draft").select("id")).length > 0;
  if (p.action === "x") {
    if (!(await claim("cancelled"))) return tell("Too late: it's already being sent.");
    await db.from("message_replies").update({ body: null, buyer: null }).eq("id", mine.id);
    await tell(); return edit(`Cancelled. Nothing went to ${mine.buyer || "the buyer"}.`);
  }
  if (p.action === "s") {
    // Somebody answered while this was waiting. Ask once more.
    const row = must(await db.from("ebay_messages").select("answered_at,answered_by").eq("id", mine.message_row).limit(1))[0];
    if (row?.answered_at && Date.parse(row.answered_at) > Date.parse(mine.created_at)) {
      await tell("This buyer was answered while your reply was waiting.");
      return edit(`⚠️ Answered ${row.answered_by ? `by ${row.answered_by}` : "on eBay"} at ${clock(row.answered_at)}, after you wrote this.\n\n${head("Not sent yet. To", mine.buyer)}\n\n${mine.body}`, draftButtons(mine.id, true));
    }
  }
  if (!(await claim("sending"))) return tell("Somebody just pressed that.");
  await tell();
  const at = Date.now(), by = q.from?.first_name || mine.by_name || "";
  const done = async () => {
    must(await db.from("message_replies").update({ status: "sent", sent_at: iso(Date.now()), body: null, buyer: null }).eq("id", mine.id).select("id"));
    await edit(`✅ ${head("Sent to", mine.buyer)}\n\n${mine.body}\n\n${by ? `${by}, ` : ""}${clock(Date.now())}`);
    await answered(ctx, link, mine.conversation_id, { at: Date.now(), by, before: Date.now() });
  };
  let ebay;
  try { ebay = await ctx.ebay(); } catch (e) {
    await db.from("message_replies").update({ status: "draft" }).eq("id", mine.id);
    return edit(`❌ Not sent. ${e.message}\n\n${head("To", mine.buyer)}\n\n${mine.body}`, draftButtons(mine.id));
  }
  try { await ebay.send(mine.conversation_id, mine.body); }
  catch (e) {
    if (!e.unsure) {
      await db.from("message_replies").update({ status: "draft" }).eq("id", mine.id);
      return edit(`❌ Not sent. ${e.message}\n\n${head("To", mine.buyer)}\n\n${mine.body}`, draftButtons(mine.id));
    }
    // It may have gone. Look for it before saying anything.
    const flat = (s) => plain(s).replace(/\s+/g, " ");
    const there = await ebay.messages(mine.conversation_id).then((ms) => ms.some((m) => Date.parse(m.createdDate) > at - 60_000 && flat(m.messageBody) === flat(mine.body)), () => false);
    if (!there) {
      await db.from("message_replies").update({ status: "unknown" }).eq("id", mine.id);
      return edit(`⚠️ eBay didn't confirm this one, so it may or may not have gone. Look on eBay before sending it again.\n\n${head("To", mine.buyer)}\n\n${mine.body}`, { inline_keyboard: [[{ text: "Open eBay messages", url: MESSAGES_URL }]] });
    }
  }
  await done();
  await ebay.markRead(mine.conversation_id).catch(() => {});
}

/* ---------- setting it up ---------- */

const hex = () => randomBytes(24).toString("hex");
export async function connectBot(db, userId, token, origin, { makeBot: make = makeBot } = {}) {
  if (!/^\d{5,20}:[\w-]{30,100}$/.test(token || "")) throw new Error("That doesn't look like a bot token. BotFather's looks like 123456789:AA…");
  if (!/^https:\/\/[a-z0-9.-]+$/.test(origin)) throw new Error("This only works on the live app.");
  const bot = make(token), me = await bot("getMe"), url = `${origin}/api/messages/telegram`;
  const now = await bot("getWebhookInfo");
  // A bot can only answer to one place. Taking the daily posts' bot would break its buttons.
  if (now.url && now.url !== url) throw new Error("That bot is already being used for something else, such as the daily posts. Make a new one in BotFather for messages.");
  const old = await linkBy(db, "user_id", userId), hook_secret = hex();
  // Before the save, so a bot Telegram won't connect is never shown as connected.
  await bot("setWebhook", { url, secret_token: hook_secret, allowed_updates: ["message", "callback_query"], drop_pending_updates: true });
  must(await db.from("message_links").upsert({ user_id: userId, app_url: origin, bot_token: token, bot_name: me.username, hook_secret, check_key: old?.check_key || hex(), quick: old?.quick || QUICK, started_at: old?.started_at || iso(Date.now()), fails: 0, last_error: null, ...(old?.bot_token !== token && { chat_id: null }) }, { onConflict: "user_id" }).select("user_id"));
  return me.username;
}
export async function pairLinks(db, link) {
  const code = randomBytes(18).toString("base64url");
  must(await patchLink(db, link, { pair_code: code, pair_until: iso(Date.now() + PAIR) }).select("user_id"));
  return { private: `https://t.me/${link.bot_name}?start=${code}`, group: `https://t.me/${link.bot_name}?startgroup=${code}` };
}
export async function saveQuick(db, link, list) {
  const { quick, error } = cleanQuick(list);
  if (error) throw new Error(error);
  must(await patchLink(db, link, { quick }).select("user_id"));
}
/** Stop, and forget everything this kept. */
export async function turnOff(db, userId, { makeBot: make = makeBot } = {}) {
  const link = await linkBy(db, "user_id", userId);
  if (!link) return;
  must(await db.from("message_links").delete().eq("user_id", userId).select("user_id"));
  await make(link.bot_token)("deleteWebhook").catch(() => {});
}
