/**
 * Reads behind lib/printings.js. Every price is already paid for: nothing here
 * can spend a SoldComps request.
 */
import { cardFromRow, queryForCard } from "./card-query.js";
import { versionsOf } from "./printings.js";
import { createServiceClient } from "./supabase.js";

const COLUMNS = "cardmarket_id,name,collector_number,rarity,expansion,expansion_code,game,image_small";
const plainNumber = (n) => /^\d{1,3}$/.test(String(n || "").trim());
const rows = ({ data, error }) => { if (error) throw new Error(`versions: ${error.message}`); return data || []; };
const newest = (xs) => xs.map((r) => String(r.looked_at).slice(0, 10)).sort().at(-1) || null;

/** The sweep files a number's prices under its first ordinary product, so a card is read by that one. */
export function ordinary(list) {
  const by = new Map();
  for (const r of [...list].sort((a, b) => a.cardmarket_id - b.cardmarket_id)) {
    if (plainNumber(r.collector_number) && !/promo|fixed|code card/i.test(r.rarity || "") && !by.has(Number(r.collector_number))) by.set(Number(r.collector_number), r);
  }
  return by;
}

const pricesFor = async (db, ids) => {
  const parts = await Promise.all(Array.from({ length: Math.ceil(ids.length / 150) }, (_, i) => db.from("swept_prices").select("card_id,printing,pence,used,looked_at").in("card_id", ids.slice(i * 150, i * 150 + 150))));
  return parts.flatMap(rows);
};
const byPrinting = (list) => Object.fromEntries(list.map((r) => [r.printing, { pence: r.pence, used: r.used }]));

/** Every card of a set with its versions, in number order, or null when the set hasn't been swept. Throws when it can't be read. */
export async function loadSetVersions(set) {
  const db = createServiceClient();
  const cards = ordinary(rows(await db.from("card_catalog").select(COLUMNS).eq("game", "pokemon").eq("expansion", set).order("cardmarket_id").limit(1000)));
  if (!cards.size) return null;
  const list = [...cards.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => r);
  const ids = list.map((r) => r.cardmarket_id);
  const [prices, guides, gauges] = await Promise.all([pricesFor(db, ids), db.from("post_items").select("id,pence").eq("kind", "card").eq("lang", "en").eq("set_name", set).limit(1000).then(rows), db.from("swept_gauges").select("printing,low_pence,high_pence,lists").eq("set_name", set).then(rows)]);
  if (!prices.length) return null;
  const guideOf = new Map(guides.map((r) => [Number(r.id), r.pence]));
  const mine = Map.groupBy(prices, (r) => Number(r.card_id));
  return {
    to: newest(prices), gauges: gauges.map((g) => ({ printing: g.printing, low: g.low_pence, high: g.high_pence, lists: g.lists })),
    cards: list.map((r) => { const c = cardFromRow(r); return { id: Number(c.id), name: c.name, number: c.number, rarity: c.rarity, q: queryForCard(c), guide: guideOf.get(Number(c.id)) ?? null, found: byPrinting(mine.get(Number(c.id)) || []) }; })
  };
}

/**
 * Versions for a list of cards somebody is keeping: card id to its versions, for
 * the ones in a swept set. `cards` carry `guidePence`, and `soldPence` where the
 * card's own page has a price, which wins.
 */
export async function loadVersionsFor(cards) {
  const mine = cards.filter((c) => c.set && plainNumber(c.number)), out = new Map();
  if (!mine.length) return out;
  const db = createServiceClient(), sets = [...new Set(mine.map((c) => c.set))];
  const gauges = Map.groupBy(rows(await db.from("swept_gauges").select("set_name,printing,low_pence,high_pence,lists").in("set_name", sets)), (g) => g.set_name);
  const swept = mine.filter((c) => gauges.has(c.set));
  if (!swept.length) return out;
  const found = Map.groupBy(rows(await db.from("card_catalog").select("cardmarket_id,name,collector_number,rarity,expansion").eq("game", "pokemon")
    .in("expansion", [...gauges.keys()]).in("collector_number", [...new Set(swept.map((c) => c.number))]).order("cardmarket_id").limit(1000)), (r) => r.expansion);
  const firsts = new Map([...found].map(([set, list]) => [set, ordinary(list)]));
  const pairs = swept.map((c) => [c, firsts.get(c.set)?.get(Number(c.number))]).filter(([, r]) => r);
  const prices = Map.groupBy(await pricesFor(db, [...new Set(pairs.map(([, r]) => r.cardmarket_id))]), (r) => Number(r.card_id));
  for (const [c, r] of pairs) {
    out.set(c.id, versionsOf({ set: c.set, row: { number: c.number, rarity: r.rarity }, found: byPrinting(prices.get(Number(r.cardmarket_id)) || []), guide: c.guidePence ?? null,
      gauges: gauges.get(c.set).map((g) => ({ printing: g.printing, low: g.low_pence, high: g.high_pence, lists: g.lists })), known: c.soldPence ? { pence: c.soldPence, used: c.soldUsed } : null }));
  }
  return out;
}

/** One card's versions for its own page, or null when we have none to show. */
export async function loadCardVersions(id) {
  const db = createServiceClient();
  const [row] = rows(await db.from("card_catalog").select(COLUMNS).eq("cardmarket_id", id).limit(1));
  if (!row || row.game !== "pokemon" || !row.expansion || !plainNumber(row.collector_number)) return null;
  const same = ordinary(rows(await db.from("card_catalog").select(COLUMNS).eq("game", "pokemon").eq("expansion", row.expansion).eq("collector_number", row.collector_number).limit(20))).get(Number(row.collector_number));
  // A stamped or jumbo copy shares the number and isn't any of these.
  if (!same || same.name !== row.name) return null;
  const [prices, gauges, guide] = await Promise.all([
    pricesFor(db, [same.cardmarket_id]),
    db.from("swept_gauges").select("printing,low_pence,high_pence,lists").eq("set_name", row.expansion).then(rows),
    db.from("post_items").select("pence").eq("id", same.cardmarket_id).limit(1).then(rows)
  ]);
  if (!prices.length && !gauges.length) return null;
  const versions = versionsOf({ set: row.expansion, row: { number: row.collector_number, rarity: same.rarity }, found: byPrinting(prices), guide: guide[0]?.pence ?? null,
    gauges: gauges.map((g) => ({ printing: g.printing, low: g.low_pence, high: g.high_pence, lists: g.lists })) });
  return { to: newest(prices), versions };
}
