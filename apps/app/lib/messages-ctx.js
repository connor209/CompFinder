import { getValidUserAccessToken, fetchOrdersWhere } from "./ebay.js";
import { makeMessages } from "./ebay-messages.js";
import { makeBot } from "./messages-run.js";
import { loadPackedOrderIds } from "./packed-store.js";

/** The real database, bot and eBay behind lib/messages-run.js. Server only. */
export async function ebayFor(admin, userId) {
  const token = await getValidUserAccessToken(admin, userId);
  if (!token) throw new Error("eBay isn't connected. Connect it in CompFinder's Settings.");
  return { token, api: makeMessages(token) };
}

export async function checkCtx(admin, link) {
  const { data: acct } = await admin.from("ebay_accounts").select("ebay_username,message_scope").eq("user_id", link.user_id).maybeSingle();
  if (!acct) throw new Error("eBay isn't connected. Connect it in CompFinder's Settings.");
  if (!acct.message_scope) throw new Error("eBay hasn't been asked for messages yet. In CompFinder's Settings, press Allow messages.");
  const { token, api } = await ebayFor(admin, link.user_id), user = link.user_id;
  return {
    db: admin, bot: makeBot(link.bot_token), ebay: api, me: acct.ebay_username,
    orders: (days) => fetchOrdersWhere(token, `creationdate:[${new Date(Date.now() - days * 86_400_000).toISOString()}..]`),
    listing: async (id) => {
      const { data, error } = await admin.from("ebay_listings").select("title,price_value,price_currency,quantity").eq("user_id", user).eq("ebay_item_id", id).limit(1);
      if (error) throw error;
      return data[0] || null;
    },
    // The copy that was pulled for each line, which is the SKU to look for.
    skus: async (lineIds) => {
      const { data, error } = await admin.from("stack_cards").select("sku,pulled_line").eq("user_id", user).in("pulled_line", lineIds);
      if (error) throw error;
      // A lab copy is held for its sale as "<line>#<unit>" from the moment it sells.
      const lab = await admin.from("stack_cards").select("sku,reserved_line").eq("user_id", user).in("reserved_line", lineIds.flatMap((l) => [1, 2, 3, 4, 5].map((n) => `${l}#${n}`)));
      const out = new Map(), add = (line, sku) => { const had = out.get(line) || []; if (sku && !had.includes(sku)) out.set(line, [...had, sku]); };
      for (const c of data) add(String(c.pulled_line), c.sku);
      for (const c of lab.data || []) add(String(c.reserved_line).split("#")[0], c.sku);
      for (const [k, v] of out) out.set(k, v.join(", "));
      return out;
    },
    packed: async (orderId) => { const r = await loadPackedOrderIds(admin, [orderId]); return r.ok ? r.ids.has(orderId) : null; }
  };
}
