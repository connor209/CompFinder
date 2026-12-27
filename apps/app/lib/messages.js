/**
 * Buyers' messages in Telegram: what one says, which order it goes with, and
 * what each button means. Pure: no network, no database.
 */
export const QUICK = [
  { label: "Posted today", text: "Hi, your order was posted today. Thank you!" },
  { label: "Combined postage", text: "Hi, yes, I can combine postage. Add everything to your basket and ask for a total before you pay." },
  { label: "Looking into it", text: "Hi, thanks for letting me know. I'll look into it and get back to you." }
];
export const MESSAGES_URL = "https://mesg.ebay.co.uk/mesgweb/ViewMessages/0";

const london = (t, o) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", ...o }).format(new Date(t));
export const day = (t) => london(t, { day: "numeric", month: "short" });
export const clock = (t) => london(t, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const gbp = (m) => (m?.value == null || !Number.isFinite(Number(m.value)) ? null : `${m.currency && m.currency !== "GBP" ? `${m.currency} ` : "£"}${Number(m.value).toFixed(2)}`);
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
export const same = (a, b) => !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** A message as words. eBay can wrap one in HTML; Telegram gets plain text either way. */
export function plain(body) {
  return String(body || "")
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>|<\/(p|div|tr|li)>/gi, "\n").replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&#(\d{1,7});/g, (m, n) => (n > 0 && n <= 0x10ffff ? String.fromCodePoint(+n) : m)).replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, n) => ENT[n])
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * The buyer's orders, and which one the message is about. An order is only
 * "this one" when it holds the listing the message names; anything else is
 * their latest order, and is called that.
 */
export function matchOrders(orders, buyer, itemId) {
  const theirs = (orders || []).filter((o) => same(o.buyer?.username, buyer)).sort((a, b) => Date.parse(b.creationDate) - Date.parse(a.creationDate));
  const on = itemId ? theirs.filter((o) => (o.lineItems || []).some((l) => String(l.legacyItemId) === String(itemId))) : [];
  const main = on[0] || theirs[0] || null;
  return { main, how: on.length ? "item" : main ? "latest" : null, sameItem: on.length, others: theirs.filter((o) => o !== main) };
}

/** What has happened to an order, in words. `packed` is ours: true, false, or null when we couldn't tell. */
export function orderStatus(o, packed) {
  const out = [], c = o.cancelStatus?.cancelState;
  if (c === "CANCELED") out.push("Cancelled");
  else if (c === "IN_PROGRESS" || o.cancelStatus?.cancelRequests?.length) out.push("⚠️ Cancellation asked for");
  const p = { PENDING: "Not paid yet", FAILED: "Payment failed", FULLY_REFUNDED: "Refunded in full", PARTIALLY_REFUNDED: "Partly refunded" }[o.orderPaymentStatus];
  if (p) out.push(p);
  if (c !== "CANCELED") {
    if (o.orderFulfillmentStatus === "FULFILLED") out.push("Label printed or marked posted on eBay");
    else out.push(o.orderFulfillmentStatus === "IN_PROGRESS" ? "Partly posted" : "Not posted yet");
    if (packed === true) out.push("packed");
    else if (packed === false && o.orderFulfillmentStatus === "FULFILLED") out.push("not ticked as packed in CompFinder");
  }
  return out.join(" · ");
}

function orderLines(o, { skus, packed, tracking }) {
  const out = [`${day(o.creationDate)} · ${gbp(o.pricingSummary?.total) || "total unknown"}`], items = o.lineItems || [];
  for (const l of items.slice(0, 8)) {
    const v = (l.variationAspects || []).map((a) => a?.value).filter(Boolean).join(" "), sku = skus?.get(String(l.lineItemId)) || (/^CS-/i.test(l.sku || "") ? "" : l.sku);
    out.push(`• ${cut(v || l.title || "A card", 90)}${l.quantity > 1 ? ` ×${l.quantity}` : ""}${sku ? ` (${sku})` : ""}`);
  }
  if (items.length > 8) out.push(`• and ${items.length - 8} more`);
  out.push(orderStatus(o, packed));
  for (const t of (tracking || []).slice(0, 3)) out.push(`Tracking: ${[t.carrier, t.number].filter(Boolean).join(" ")}`);
  const to = o.fulfillmentStartInstructions?.[0]?.shippingStep?.shipTo;
  if (to?.fullName) out.push(`Going to: ${[to.fullName, to.contactAddress?.city].filter(Boolean).join(", ")}`);
  return out;
}

/** The whole message. `match` null means the orders couldn't be read, which is never "no orders". */
export function compose({ buyer, messages, before, itemId, listing, match, skus, packed, tracking }) {
  const out = [`✉️ ${buyer}`, ""];
  if (before) out.push(`You last said: “${cut(plain(before.messageBody).replace(/\s+/g, " "), 160)}”`, "");
  for (const m of messages) out.push(cut(plain(m.messageBody), Math.floor(2200 / messages.length)) || "(no words)", "");
  const media = messages.flatMap((m) => m.messageMedia || []);
  if (media.length) out.push(`📎 ${media.length} attached`, "");
  const about = () => {
    const l = listing, bits = [gbp(l?.price_value != null ? { value: l.price_value, currency: l.price_currency } : null), l && (l.quantity == null ? null : l.quantity > 0 ? `${l.quantity} for sale` : "sold out")].filter(Boolean);
    return l ? [cut(l.title || "A listing of ours", 120), ...(bits.length ? [bits.join(" · ")] : [])] : [`Listing ${itemId}, which isn't in CompFinder's list`];
  };
  if (!match) {
    if (itemId) out.push("ABOUT THIS LISTING", ...about(), "");
    out.push("⚠️ I couldn't read their orders from eBay just now. Check before you answer.");
  } else if (match.how === "item") {
    out.push(match.sameItem > 1 ? `THEIR LATEST ORDER OF THIS (they have ${match.sameItem})` : "THIS ORDER", ...orderLines(match.main, { skus, packed, tracking }));
  } else {
    if (itemId) out.push("QUESTION BEFORE BUYING", ...about());
    if (match.main) out.push(...(itemId ? [""] : []), itemId ? "THEIR LATEST ORDER, FOR SOMETHING ELSE" : "MAYBE THIS ONE: THEIR LATEST ORDER", ...orderLines(match.main, { skus, packed, tracking }));
    else out.push(itemId ? "They haven't bought from us in the last 90 days." : "No order from them in the last 90 days.");
  }
  if (match?.others.length) out.push("", `Other orders: ${match.others.slice(0, 5).map((o) => `${day(o.creationDate)} ${gbp(o.pricingSummary?.total) || ""}`.trim()).join(", ")}${match.others.length > 5 ? `, and ${match.others.length - 5} more` : ""}`);
  out.push("", "Reply to this message to answer.");
  return cut(out.join("\n"), 4000);
}

/** The buyer's name off one of our own messages, for the words on a preview. The conversation decides who gets it. */
export const buyerFrom = (text) => /^✉️ (.{1,80})$/m.exec(text || "")?.[1] || null;

/** Where "Open on eBay" goes. */
export const openUrl = (match, itemId) => (match?.how === "item" || (match?.main && !itemId) ? `https://www.ebay.co.uk/mesh/ord/details?orderid=${encodeURIComponent(match.main.orderId)}`
  : /^\d+$/.test(itemId || "") ? `https://www.ebay.co.uk/itm/${itemId}` : MESSAGES_URL);

export function messageButtons(rowId, quick, url, answered) {
  const rows = answered ? [[{ text: `✅ Answered ${answered.by ? `by ${cut(answered.by, 20)}` : "on eBay"} at ${clock(answered.at)}`, callback_data: "ok" }]] : [];
  if (!answered) for (let i = 0; i < quick.length; i += 2) rows.push(quick.slice(i, i + 2).map((q, k) => ({ text: cut(q.label, 30), callback_data: `q|${rowId}|${i + k}` })));
  rows.push([{ text: "Open on eBay", url }]);
  return { inline_keyboard: rows };
}
export const draftButtons = (id, anyway) => ({ inline_keyboard: [[{ text: anyway ? "Send anyway" : "Send", callback_data: `${anyway ? "f" : "s"}|${id}` }, { text: "Cancel", callback_data: `x|${id}` }]] });

/** { action, id, n }, or null for anything we didn't make. */
export function readPress(data) {
  const m = /^(?:(q)\|(\d{1,15})\|(\d)|([sfx])\|(\d{1,15}))$/.exec(String(data || ""));
  return m ? { action: m[1] || m[4], id: Number(m[2] || m[5]), n: m[3] == null ? null : Number(m[3]) } : null;
}

/** Saved quick replies, tidied, or the reason they can't be. */
export function cleanQuick(list) {
  const out = (Array.isArray(list) ? list : []).map((q) => ({ label: String(q?.label || "").trim(), text: String(q?.text || "").trim() })).filter((q) => q.label || q.text);
  if (out.length > 6) return { error: "Six quick replies at most." };
  if (out.some((q) => !q.label || !q.text)) return { error: "Each quick reply needs a button name and a message." };
  if (out.some((q) => q.label.length > 30)) return { error: "Button names can be 30 characters at most." };
  if (out.some((q) => q.text.length > 2000)) return { error: "eBay allows 2,000 characters in a message." };
  return { quick: out };
}
