/**
 * Buyers' messages in Telegram, run through the real code with a pretend eBay,
 * Telegram and database. What it holds: nothing reaches a buyer without Send, nothing
 * is sent or passed on twice, an order is never guessed, only our chat is
 * listened to, and what a buyer wrote is never kept.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EBAY_SCOPES, MESSAGE_SCOPE, getAuthorizeUrl, refreshAccessToken } from "../apps/app/lib/ebay.js";
import { makeMessages } from "../apps/app/lib/ebay-messages.js";
import { QUICK, buyerFrom, cleanQuick, compose, matchOrders, messageButtons, openUrl, orderStatus, plain, readPress } from "../apps/app/lib/messages.js";
import { check, checkAndNote, connectBot, hear, linkBy, makeBot, pairLinks, turnOff } from "../apps/app/lib/messages-run.js";

/* A database that behaves like the real one for the calls made here. */
function fakeDb(tables) {
  const uniq = { ebay_messages: ["user_id", "message_id"], message_replies: ["user_id", "from_msg"] };
  let ids = 100;
  const from = (t) => {
    const rows = (tables[t] ||= []), tests = []; let op = "select", v, max = Infinity, conflict, desc;
    const run = () => {
      const hit = () => rows.filter((r) => tests.every((f) => f(r)));
      if (op === "insert" || op === "upsert") {
        if (op === "upsert") { const old = rows.find((r) => r[conflict] === v[conflict]); if (old) { Object.assign(old, v); return { data: [old], error: null }; } }
        const u = uniq[t];
        if (u && u.every((k) => v[k] != null) && rows.some((r) => u.every((k) => r[k] === v[k]))) return { data: null, error: { code: "23505", message: "dup" } };
        const r = { id: ++ids, ...(t === "ebay_messages" && { tg_ids: [], answered_at: null }), ...(t === "message_replies" && { status: "draft", created_at: new Date().toISOString() }), ...v };
        rows.push(r); return { data: [{ ...r }], error: null };
      }
      const got = hit();
      if (op === "update") got.forEach((r) => Object.assign(r, v));
      if (op === "delete") { tables[t] = rows.filter((r) => !got.includes(r)); }
      return { data: got.sort((a, b) => (desc ? b.id - a.id : 0)).slice(0, max).map((r) => ({ ...r })), error: null };
    };
    const time = (x) => (typeof x === "string" && /^\d{4}-/.test(x) ? Date.parse(x) : x);
    const q = {
      select: () => q, insert: (x) => ((op = "insert"), (v = x), q), update: (x) => ((op = "update"), (v = x), q), delete: () => ((op = "delete"), q),
      upsert: (x, o) => ((op = "upsert"), (v = x), (conflict = o.onConflict), q),
      eq: (k, x) => (tests.push((r) => (x === "{}" ? !r[k]?.length : time(r[k]) === time(x))), q), in: (k, x) => (tests.push((r) => x.includes(r[k])), q), is: (k, x) => (tests.push((r) => (r[k] ?? null) === x), q),
      lt: (k, x) => (tests.push((r) => time(r[k]) < time(x)), q), gt: (k, x) => (tests.push((r) => time(r[k]) > time(x)), q),
      contains: (k, x) => (tests.push((r) => x.every((y) => r[k]?.includes(y))), q), order: (k, o) => ((desc = o?.ascending === false), q), limit: (n) => ((max = n), q),
      then: (ok, no) => Promise.resolve().then(run).then(ok, no)
    };
    return q;
  };
  return { from, tables };
}
function fakeBot() {
  let n = 0; const calls = [], fail = new Set();
  const bot = async (m, b) => { calls.push([m, b]); if (fail.has(m)) throw new Error("Telegram: no"); return { message_id: ++n }; };
  return Object.assign(bot, { calls, fail, of: (m) => calls.filter((c) => c[0] === m).map((c) => c[1]), clear: () => { calls.length = 0; } });
}
const T0 = Date.now() - 3_600_000, at = (min) => new Date(T0 + min * 60_000).toISOString();
const msg = (id, from, body, min, more = {}) => ({ messageId: id, senderUsername: from, messageBody: body, createdDate: at(min), ...more });
const conv = (id, latest, item) => ({ conversationId: id, conversationType: "FROM_MEMBERS", latestMessage: latest, ...(item && { referenceType: "LISTING", referenceId: item }) });
const order = (id, who, item, days, more = {}) => ({ orderId: id, buyer: { username: who }, creationDate: new Date(Date.now() - days * 86_400_000).toISOString(), orderFulfillmentStatus: "NOT_STARTED", orderPaymentStatus: "PAID", pricingSummary: { total: { value: "31.50", currency: "GBP" } }, lineItems: [{ lineItemId: `L${id}`, legacyItemId: item, title: "Umbreon VMAX 215/203", sku: "A14", quantity: 1 }], fulfillmentStartInstructions: [{ shippingStep: { shipTo: { fullName: "J. Smith", contactAddress: { city: "Leeds" } } } }], ...more });

/* ---- which order ---- */
const os = [order("1", "FanA", "10", 9), order("2", "fana", "20", 2), order("3", "other", "10", 1)];
assert.equal(matchOrders(os, "fana", "10").main.orderId, "1", "the order with this listing, not the newest");
assert.equal(matchOrders(os, "fana", "10").how, "item");
assert.equal(matchOrders(os, "fana", "99").how, "latest", "never called this order");
assert.equal(matchOrders(os, "fana", null).main.orderId, "2"); assert.equal(matchOrders(os, "nobody", "10").main, null);
const words = (o) => compose({ buyer: "fana", messages: [msg("m", "fana", "Posted yet?", 1)], itemId: "10", listing: { title: "Umbreon", price_value: 31.5, price_currency: "GBP", quantity: 0 }, match: matchOrders(os, "fana", "10"), packed: null, ...o });
for (const s of ["THIS ORDER", "£31.50", "(A14)", "Not posted yet", "Going to: J. Smith, Leeds", "Other orders:"]) assert.ok(words({}).includes(s), s);
const pre = words({ itemId: "99", match: matchOrders(os, "fana", "99") });
assert.ok(pre.includes("QUESTION BEFORE BUYING") && pre.includes("FOR SOMETHING ELSE") && pre.includes("sold out") && !pre.includes("THIS ORDER"));
const unread = words({ match: null });
assert.ok(/couldn't read their orders/.test(unread) && !/haven't bought|No order/.test(unread), "couldn't look is never 'no orders'");
assert.ok(words({ itemId: null, match: matchOrders(os, "fana", null) }).includes("MAYBE THIS ONE"));
assert.match(orderStatus({ orderFulfillmentStatus: "FULFILLED", orderPaymentStatus: "PAID" }, false), /Label printed or marked posted on eBay · not ticked as packed/, "a printed label isn't a posted parcel");
assert.ok(!/packed/.test(orderStatus({ orderFulfillmentStatus: "FULFILLED" }, null)), "unknown isn't unpacked");
assert.equal(orderStatus({ cancelStatus: { cancelState: "CANCELED" }, orderFulfillmentStatus: "NOT_STARTED" }), "Cancelled");
assert.equal(plain("<p>Hi &amp; hello<br>there</p><script>x()</script> I &lt;3 it &#39;ok&#39; 5 < 6"), "Hi & hello\nthere\n I <3 it 'ok' 5 < 6");
assert.ok(words({ messages: [msg("m", "fana", "x".repeat(9000), 1)] }).length <= 4000);
assert.equal(buyerFrom(words({})), "fana");
assert.ok(openUrl(matchOrders(os, "fana", "10"), "10").endsWith("orderid=1")); assert.ok(openUrl(matchOrders(os, "fana", "99"), "99").endsWith("/itm/99"));
assert.ok(!openUrl(null, "x/../y").includes("x"));
for (const r of messageButtons(999999999999999, QUICK, "https://x.y").inline_keyboard.flat()) assert.ok(!r.callback_data || r.callback_data.length <= 64);
for (const d of ["", "s|", "s|1|2", "ok|a|2026-01-01|b", "q|1", "z|1", "s|1e9"]) assert.equal(readPress(d), null, d);
assert.deepEqual(readPress("q|12|1"), { action: "q", id: 12, n: 1 });
assert.ok(cleanQuick([{ label: "x", text: "" }]).error); assert.deepEqual(cleanQuick([{ label: " a ", text: " b " }, {}]).quick, [{ label: "a", text: "b" }]);

/* ---- from eBay to Telegram ---- */
const link = { user_id: "us", chat_id: 77, bot_name: "b", bot_token: "t", quick: QUICK, started_at: at(0), fails: 0 };
function world({ convs, threads = {}, orders = os }) {
  const db = fakeDb({ message_links: [{ ...link }] }), bot = fakeBot(), sent = [], read = [];
  const ebay = { recent: async () => convs, messages: async (id) => threads[id] || [], send: async (c, t) => { sent.push([c, t]); }, markRead: async (c) => { read.push(c); }, tracking: async () => [{ carrier: "Royal Mail", number: "AB1" }] };
  const ctx = { db, bot, ebay, me: "Us", orders: async () => orders, listing: async () => null, skus: async () => new Map(), packed: async () => null };
  return { db, bot, sent, read, ebay, ctx, h: { db, bot, ebay: async () => ebay } };
}
const older = msg("old", "fana", "from before we set this up", -30), one = msg("m1", "fana", "SECRETWORDS posted yet?", 5), two = msg("m2", "fana", "Hello?", 6);
let w = world({ convs: [conv("c1", two, "10"), conv("c2", older), conv("c3", msg("x", "us", "ours", 7))], threads: { c1: [older, msg("o1", "us", "Thanks for buying", 2), one, two] } });
assert.equal((await check(w.ctx, link)).passed, 1);
let out = w.bot.of("sendMessage");
assert.equal(out.length, 1, "two in a row are one message, and nothing from before");
assert.ok(out[0].text.includes("SECRETWORDS") && out[0].text.includes("Hello?") && out[0].text.includes("Thanks for buying") && !out[0].text.includes("from before"));
assert.equal(out[0].chat_id, 77); assert.ok(!out[0].parse_mode, "a buyer's words can't become formatting");
assert.equal((await check(w.ctx, link)).passed, 0, "never twice");
assert.ok(!/SECRETWORDS|Hello\?|fana/.test(JSON.stringify(w.db.tables.ebay_messages)), "no buyer's words or name are kept");
{ // Two looks at the same moment.
  const v = world({ convs: [conv("c1", one)] }); await Promise.all([check(v.ctx, link), check(v.ctx, link)]);
  assert.equal(v.bot.of("sendMessage").length, 1);
}
{ // Telegram down, then back.
  const v = world({ convs: [conv("c1", one)] }); v.bot.fail.add("sendMessage");
  const l = v.db.tables.message_links[0];
  for (let i = 0; i < 6; i++) assert.equal((await checkAndNote(v.ctx, { ...l })).ok, false);
  assert.equal(l.fails, 6); v.bot.fail.clear(); v.bot.clear();
  assert.equal((await checkAndNote(v.ctx, { ...l })).passed, 1, "a message that didn't go is tried again");
  assert.equal(l.fails, 0); assert.match(v.bot.of("sendMessage").at(-1).text, /again/);
}
{ // eBay's orders can't be read: still passed on, and said.
  const v = world({ convs: [conv("c1", one, "10")] }); v.ctx.orders = async () => { throw new Error("x"); };
  await check(v.ctx, link); assert.match(v.bot.of("sendMessage")[0].text, /couldn't read their orders/);
}
{ // A picture that won't come across is said.
  const pic = msg("m1", "fana", "look", 5, { messageMedia: [{ mediaType: "IMAGE", mediaUrl: "https://i.ebayimg.com/x.jpg" }] }), v = world({ convs: [conv("c1", pic)] });
  await check(v.ctx, link); assert.equal(v.bot.of("sendPhoto")[0].caption, "✉️ fana"); assert.equal(v.db.tables.ebay_messages[0].tg_ids.length, 2);
  const u = world({ convs: [conv("c1", pic)] }); u.bot.fail.add("sendPhoto"); await check(u.ctx, link); assert.match(u.bot.of("sendMessage")[1].text, /wouldn't come across/);
}

/* ---- replying ---- */
const [root] = out, rootId = w.db.tables.ebay_messages[0].tg_ids[0];
const reply = (text, id, more = {}) => ({ message: { message_id: id, chat: { id: 77 }, from: { first_name: "Sam" }, text, reply_to_message: { message_id: rootId, text: root.text, from: { is_bot: true } }, ...more } });
const press = (data, chat = 77, name = "Sam") => ({ callback_query: { id: "q", data, from: { first_name: name }, message: { message_id: 900, chat: { id: chat }, text: root.text } } });
const draftOf = (v) => v.db.tables.message_replies.at(-1);
w.bot.clear();
await hear(w.h, link, reply("Yes, today", 500)); await hear(w.h, link, reply("Yes, today", 500));
assert.equal(w.sent.length, 0, "a reply on its own sends nothing"); assert.equal(w.db.tables.message_replies.length, 1, "told twice, one draft");
assert.ok(w.bot.of("sendMessage")[0].text.startsWith("Not sent yet. To fana:\n\nYes, today"));
await hear(w.h, link, press(`s|${draftOf(w).id}`, 78)); assert.equal(w.sent.length, 0, "another chat's press does nothing");
await hear({ ...w.h }, link, { message: { ...reply("hi", 501).message, chat: { id: 78 } } }); assert.equal(w.db.tables.message_replies.length, 1, "nor its messages");
await Promise.all([hear(w.h, link, press(`s|${draftOf(w).id}`)), hear(w.h, link, press(`s|${draftOf(w).id}`, 77, "Alex"))]);
assert.deepEqual(w.sent, [["c1", "Yes, today"]], "two presses, one message, to the right conversation");
assert.deepEqual([draftOf(w).status, draftOf(w).body, draftOf(w).buyer], ["sent", null, null]); assert.deepEqual(w.read, ["c1"]);
assert.ok(w.db.tables.ebay_messages.every((r) => r.answered_at)); assert.match(JSON.stringify(w.bot.of("editMessageReplyMarkup")), /Answered by (Sam|Alex)/);
await hear(w.h, link, press(`s|${draftOf(w).id}`)); assert.equal(w.sent.length, 1);
w.bot.clear(); await hear(w.h, link, reply("Again", 502)); assert.match(w.bot.of("sendMessage")[0].text, /Already answered by/);
await hear(w.h, link, press(`x|${draftOf(w).id}`)); await hear(w.h, link, press(`s|${draftOf(w).id}`)); assert.equal(w.sent.length, 1, "cancelled stays cancelled");
await hear(w.h, link, press(`q|${w.db.tables.ebay_messages[0].id}|0`)); assert.equal(w.sent.length, 1, "a quick reply is shown first"); assert.equal(draftOf(w).body, QUICK[0].text);
{ // Answered by somebody else while it waited.
  const d = draftOf(w); w.db.tables.ebay_messages.forEach((r) => { r.answered_at = new Date(Date.parse(d.created_at) + 1000).toISOString(); r.answered_by = "Alex"; });
  w.bot.clear(); await hear(w.h, link, press(`s|${d.id}`)); assert.equal(w.sent.length, 1); assert.match(w.bot.of("editMessageText")[0].text, /Answered by Alex/);
  await hear(w.h, link, press(`f|${d.id}`)); assert.equal(w.sent.length, 2, "Send anyway does");
}
w.bot.clear(); await hear(w.h, link, reply("x".repeat(2001), 503)); assert.match(w.bot.of("sendMessage")[0].text, /2,001 characters/);
w.bot.clear(); await hear(w.h, link, { message: { message_id: 504, chat: { id: 77 }, text: "to nobody" } }); assert.match(w.bot.of("sendMessage")[0].text, /Reply to the buyer's message/);
w.bot.clear(); await hear(w.h, link, reply(undefined, 505)); assert.match(w.bot.of("sendMessage")[0].text, /only send words/);
{ // Rewording: the old draft can't go too.
  w.db.tables.ebay_messages.forEach((r) => { r.answered_at = at(8); });
  await hear(w.h, link, reply("first go", 506)); const d = draftOf(w);
  await hear(w.h, link, { message: { message_id: 507, chat: { id: 77 }, text: "second go", reply_to_message: { message_id: d.tg_id, text: "Not sent yet.", from: { is_bot: true } } } });
  assert.equal(d.status, "cancelled"); assert.equal(draftOf(w).body, "second go"); assert.equal(draftOf(w).buyer, "fana");
  const was = w.sent.length;
  // eBay says no: not sent, and it can be tried again.
  const send = w.ebay.send; w.ebay.send = async () => { throw Object.assign(new Error("eBay said 400: no links."), { unsure: false }); };
  w.bot.clear(); await hear(w.h, link, press(`s|${draftOf(w).id}`)); assert.match(w.bot.of("editMessageText")[0].text, /Not sent.*no links/); assert.equal(draftOf(w).status, "draft");
  // eBay doesn't answer: never "sent", never "not sent", and never again by itself.
  w.ebay.send = async () => { throw Object.assign(new Error("eBay didn't answer."), { unsure: true }); };
  w.bot.clear(); await hear(w.h, link, press(`f|${draftOf(w).id}`)); assert.match(w.bot.of("editMessageText")[0].text, /may or may not have gone/); assert.equal(draftOf(w).status, "unknown");
  w.ebay.send = send; await hear(w.h, link, press(`f|${draftOf(w).id}`)); assert.equal(w.sent.length, was);
  // It didn't answer, but it did go.
  await hear(w.h, link, reply("Third  go", 508)); w.ebay.send = async () => { throw Object.assign(new Error("x"), { unsure: true }); };
  w.ebay.messages = async () => [{ messageBody: "Third go", createdDate: new Date().toISOString() }];
  await hear(w.h, link, press(`f|${draftOf(w).id}`)); assert.equal(draftOf(w).status, "sent");
}
{ // Answered on eBay itself.
  const v = world({ convs: [conv("c1", one)] }); await check(v.ctx, link); v.ctx.ebay.recent = async () => [conv("c1", msg("r", "US", "done", 9))]; await check(v.ctx, link);
  assert.match(JSON.stringify(v.bot.of("editMessageReplyMarkup")), /✅ Answered on eBay at \d\d:\d\d/); v.bot.clear(); await check(v.ctx, link); assert.equal(v.bot.calls.length, 0, "said once");
}

/* ---- setting up ---- */
{
  const db = fakeDb({ message_links: [] }), bot = fakeBot(), token = `123456789:${"A".repeat(35)}`; let hook = "";
  const make = () => async (m, b) => { bot.calls.push([m, b]); return m === "getMe" ? { username: "our_bot" } : m === "getWebhookInfo" ? { url: hook } : true; };
  hook = "https://www.lastcomp.co.uk/api/social/telegram";
  await assert.rejects(connectBot(db, "us", token, "https://app.example", { makeBot: make }), /already being used/); assert.ok(!bot.of("setWebhook").length, "the daily posts' bot is left alone"); assert.equal(db.tables.message_links.length, 0);
  hook = ""; await connectBot(db, "us", token, "https://app.example", { makeBot: make });
  const l = await linkBy(db, "user_id", "us"); assert.equal(bot.of("setWebhook")[0].secret_token, l.hook_secret); assert.equal(l.chat_id, null);
  const code = (await pairLinks(db, l)).private.split("start=")[1];
  const start = (c, chat) => hear({ db, bot: fakeBot() }, l, { message: { chat: { id: chat }, text: `/start ${c}` } });
  await start("wrong".repeat(5), 5); assert.equal(db.tables.message_links[0].chat_id, null);
  await start(code, 77); await start(code, 666); assert.equal(db.tables.message_links[0].chat_id, 77, "the link works once");
  await turnOff(db, "us", { makeBot: make }); assert.equal(db.tables.message_links.length, 0);
}
/* ---- eBay's side ---- */
{
  const seen = [], api = (res) => makeMessages("tok", { fetch: async (u, o) => { seen.push([u, o]); return res(u); } });
  const ok = (j) => ({ ok: true, status: 200, json: async () => j });
  const got = await api((u) => ok({ conversations: [{ conversationId: u.includes("UNREAD") ? "b" : "a" }] })).recent("2026-12-27T00:00:00.000Z");
  assert.deepEqual(got.map((c) => c.conversationId), ["a", "b"]); assert.ok(seen.every(([u]) => u.includes("conversation_type=FROM_MEMBERS")));
  seen.length = 0; await api(() => ok({})).send("c1", "hi"); assert.deepEqual(JSON.parse(seen[0][1].body), { conversationId: "c1", messageText: "hi" });
  const no = (status) => api(() => ({ ok: false, status, json: async () => ({ errors: [{ message: "no" }] }) })).send("c", "x").then(() => null, (e) => e);
  assert.equal((await no(400)).unsure, false); assert.equal((await no(503)).unsure, true); assert.match((await no(403)).message, /Allow messages again/);
  assert.equal((await makeMessages("t", { fetch: async () => { throw new Error("reset"); } }).send("c", "x").catch((e) => e)).unsure, true);
  const bad = await makeBot("SECRETTOKEN", { fetch: async () => ({ status: 400, json: async () => ({ ok: false, description: "bad" }) }) })("sendMessage").catch((e) => e); assert.ok(!bad.message.includes("SECRETTOKEN"));
}
/* A connection that wasn't given the permission must never be asked for it: that stops every eBay sync. */
assert.ok(!EBAY_SCOPES.includes(MESSAGE_SCOPE)); assert.ok(!getAuthorizeUrl("s").includes("commerce.message")); assert.ok(getAuthorizeUrl("s", { messages: true }).includes("commerce.message"));
{ const real = globalThis.fetch, bodies = []; globalThis.fetch = async (u, o) => { bodies.push(String(o.body)); return { ok: true, json: async () => ({}) }; };
  await refreshAccessToken("r"); await refreshAccessToken("r", { messages: true }); globalThis.fetch = real; assert.deepEqual(bodies.map((b) => b.includes("commerce.message")), [false, true]); }

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
assert.match(read("apps/app/lib/ebay.js"), /refreshAccessToken\(acct\.refresh_token, \{ messages: acct\.message_scope === true \}\)/);
const setup = read("apps/app/app/api/messages/setup/route.js"); assert.ok(!/bot_token|hook_secret|check_key/.test(setup), "Settings is never handed a token or a key");
for (const p of ["check", "telegram"]) assert.match(read(`apps/app/app/api/messages/${p}/route.js`), /status: 401/);
for (const t of ["message_links", "ebay_messages", "message_replies"]) assert.match(read("supabase/migrations/062_ebay_messages.sql"), new RegExp(`alter table public\\.${t} enable row level security`));
console.log("✓ eBay messages: nothing goes to a buyer without Send or goes twice, orders aren't guessed, and what a buyer wrote isn't kept.");
