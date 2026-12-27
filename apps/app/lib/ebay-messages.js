/**
 * eBay's Message API: read a member's conversations, send into one. Needs the
 * commerce.message permission, which a connection only has if it was asked for
 * (MESSAGE_SCOPE in ebay.js). Shapes from eBay's published description of it.
 */
const BASE = "https://api.ebay.com/commerce/message/v1";
const ORDER = "https://api.ebay.com/sell/fulfillment/v1/order";
export const MAX_REPLY = 2000;

export function makeMessages(token, { fetch: get = fetch } = {}) {
  async function call(url, body) {
    let res;
    try {
      res = await get(url, {
        method: body ? "POST" : "GET", signal: AbortSignal.timeout(20000),
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(body && { "Content-Type": "application/json" }) },
        ...(body && { body: JSON.stringify(body) })
      });
    } catch { throw Object.assign(new Error("eBay didn't answer."), { unsure: true }); }
    if (res.ok) return res.status === 204 ? {} : res.json().catch(() => ({}));
    const j = await res.json().catch(() => null), why = j?.errors?.[0]?.longMessage || j?.errors?.[0]?.message;
    const e = new Error(res.status === 401 || res.status === 403
      ? `eBay refused (${res.status})${why ? `: ${why}` : "."} In CompFinder's Settings, press Allow messages again.`
      : `eBay said ${res.status}${why ? `: ${why}` : "."}`);
    e.status = res.status;
    // A refusal means it wasn't sent. Anything else and we can't tell.
    e.unsure = res.status >= 500;
    throw e;
  }
  const list = (q) => call(`${BASE}/conversation?${new URLSearchParams({ conversation_type: "FROM_MEMBERS", limit: "50", ...q })}`);
  return {
    /** Conversations with anything new. Asked two ways, so one eBay reads differently can't hide a message. */
    async recent(sinceIso) {
      const found = new Map();
      for (let offset = 0; offset < 200; offset += 50) {
        const j = await list({ start_time: sinceIso, offset: String(offset) });
        for (const c of j.conversations || []) found.set(String(c.conversationId), c);
        if ((j.conversations || []).length < 50) break;
      }
      const unread = await list({ conversation_status: "UNREAD" });
      for (const c of unread.conversations || []) if (!found.has(String(c.conversationId))) found.set(String(c.conversationId), c);
      return [...found.values()];
    },
    messages: async (id) => (await call(`${BASE}/conversation/${encodeURIComponent(id)}?conversation_type=FROM_MEMBERS&limit=50`)).messages || [],
    send: (conversationId, messageText) => call(`${BASE}/send_message`, { conversationId, messageText }),
    markRead: (conversationId) => call(`${BASE}/update_conversation`, { conversationId, conversationType: "FROM_MEMBERS", read: true }),
    tracking: async (orderId) => ((await call(`${ORDER}/${encodeURIComponent(orderId)}/shipping_fulfillment`)).fulfillments || [])
      .filter((f) => f.shipmentTrackingNumber).map((f) => ({ number: String(f.shipmentTrackingNumber), carrier: f.shippingCarrierCode || "" }))
  };
}
