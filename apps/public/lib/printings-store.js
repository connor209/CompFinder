/**
 * Reads behind lib/printings.js. Every price is already paid for: nothing here
 * can spend a SoldComps request.
 */
import { cardFromRow, queryForCard } from "./card-query.js";
import { cardsOfSet } from "./set-cards.js";
import { versionsOf } from "./printings.js";
import { weeklyFrom } from "./sold-weekly.js";
import { createServiceClient } from "./supabase.js";
import { guideEur } from "./market/build.js";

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
/** Every row of a read, a thousand at a time. `ask` must put them in one fixed order. */
async function all(ask) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const got = rows(await ask().range(from, from + 999));
    out.push(...got);
    if (got.length < 1000) return out;
  }
}
/** Each card with the product the sweep files its prices under. A stamped or jumbo copy under another name has none. */
async function sweptAs(db, cards) {
  if (!cards.length) return [];
  const found = Map.groupBy(await all(() => db.from("card_catalog").select(COLUMNS).eq("game", "pokemon").in("expansion", [...new Set(cards.map((c) => c.set))])
    .in("collector_number", [...new Set(cards.map((c) => c.number))]).order("cardmarket_id")), (r) => r.expansion);
  const firsts = new Map([...found].map(([set, list]) => [set, ordinary(list)]));
  return cards.map((c) => [c, firsts.get(c.set)?.get(Number(c.number))]).filter(([c, r]) => r && cardFromRow(r).name === c.name);
}
const byPrinting = (list) => Object.fromEntries(list.map((r) => [r.printing, { pence: r.pence, used: r.used }]));

/**
 * Every card of a set, in number order, with what the sweeps found where the set
 * has been swept (`to` is null where it hasn't). Null when we hold no cards by
 * that name. Throws when it can't be read.
 */
export async function loadSetVersions(set) {
  const db = createServiceClient();
  const listed = rows(await db.from("card_catalog").select(COLUMNS).eq("game", "pokemon").eq("expansion", set).order("cardmarket_id").limit(1000));
  const cards = cardsOfSet(listed);
  if (!cards.length) return null;
  const filed = new Map([...ordinary(listed).values()].map((r) => [queryForCard(cardFromRow(r)), Number(r.cardmarket_id)]));
  const [prices, items, gauges] = await Promise.all([pricesFor(db, [...filed.values()]), db.from("post_items").select("id,pence,image").eq("kind", "card").eq("lang", "en").eq("set_name", set).limit(1000).then(rows), db.from("swept_gauges").select("printing,low_pence,high_pence,lists").eq("set_name", set).then(rows)]);
  // post_items leaves out anything averaging under a euro, which is most of a set's commons.
  const missing = cards.filter((c) => !items.some((r) => Number(r.id) === c.id)).map((c) => c.id), cheap = new Map();
  if (missing.length) {
    const [rate, ...parts] = await Promise.all([db.from("fx_rates").select("rate").eq("pair", "EURGBP").maybeSingle(), ...Array.from({ length: Math.ceil(missing.length / 150) }, (_, i) => db.from("cm_price_latest").select("cardmarket_id,avg7,avg30,trend").in("cardmarket_id", missing.slice(i * 150, i * 150 + 150)))]);
    for (const r of parts.flatMap(rows)) if (guideEur(r) > 0) cheap.set(Number(r.cardmarket_id), Math.max(1, Math.round(guideEur(r) * (Number(rate.data?.rate) || 0.85) * 100)));
  }
  const itemOf = new Map(items.map((r) => [Number(r.id), r])), mine = Map.groupBy(prices, (r) => Number(r.card_id));
  return {
    to: newest(prices), gauges: gauges.map((g) => ({ printing: g.printing, low: g.low_pence, high: g.high_pence, lists: g.lists })),
    // The ordinary one's guide or none: a stamped promo's average isn't this card's.
    cards: cards.map(({ ids, ...c }) => ({ ...c, image: c.image || ids.map((id) => itemOf.get(id)?.image).find(Boolean) || null, guide: itemOf.get(c.id)?.pence ?? cheap.get(c.id) ?? null, found: byPrinting(mine.get(filed.get(c.q)) || []) }))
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
  const pairs = await sweptAs(db, mine);
  const prices = Map.groupBy(await pricesFor(db, [...new Set(pairs.map(([, r]) => r.cardmarket_id))]), (r) => Number(r.card_id));
  // A swept set has prices or guides. One with neither has nothing to say, so its cards are left as they were.
  const swept = new Set(pairs.filter(([c, r]) => gauges.has(c.set) || prices.has(Number(r.cardmarket_id))).map(([c]) => c.set));
  for (const [c, r] of pairs.filter(([c]) => swept.has(c.set))) {
    out.set(c.id, versionsOf({ set: c.set, row: { number: c.number, rarity: r.rarity }, found: byPrinting(prices.get(Number(r.cardmarket_id)) || []), guide: c.guidePence ?? null,
      gauges: (gauges.get(c.set) || []).map((g) => ({ printing: g.printing, low: g.low_pence, high: g.high_pence, lists: g.lists })), known: c.soldPence ? { pence: c.soldPence, used: c.soldUsed } : null }));
  }
  return out;
}

/**
 * Each card's eBay UK sales by week, by version: card id to { plain, reverse, ... }
 * against `dates`. The ordinary copy is the tracker's sales and the sweep's together.
 */
export async function loadSoldWeekly(ids, dates) {
  const db = createServiceClient(), since = new Date(Date.parse(dates[0]) - 45 * 86400000).toISOString().slice(0, 10), out = {};
  const cards = rows(await db.from("card_catalog").select(COLUMNS).eq("game", "pokemon").in("cardmarket_id", ids)).map(cardFromRow);
  const pairs = await sweptAs(db, cards.filter((c) => c.set && plainNumber(c.number)));
  const filed = new Map(pairs.map(([c, r]) => [Number(c.id), Number(r.cardmarket_id)])), wanted = [...new Set(filed.values())];
  const [own, swept] = await Promise.all([
    all(() => db.from("sold_sales").select("card_id,item_id,sold_on,pence,uk").in("card_id", ids).gte("sold_on", since).order("card_id").order("item_id").order("sold_on")),
    wanted.length ? all(() => db.from("swept_sales").select("card_id,printing,item_id,sold_on,pence").in("card_id", wanted).gte("sold_on", since).order("card_id").order("printing").order("item_id").order("sold_on")) : []
  ]);
  const sale = (r) => ({ id: r.item_id, on: r.sold_on, pence: r.pence });
  const ownBy = Map.groupBy(own, (r) => Number(r.card_id)), sweptBy = Map.groupBy(swept, (r) => Number(r.card_id));
  for (const id of ids) {
    const mine = Map.groupBy(sweptBy.get(filed.get(id)) || [], (r) => r.printing), tracked = ownBy.get(id) || [];
    const uk = [...tracked.filter((r) => r.uk), ...(mine.get("plain") || [])];
    const by = { plain: weeklyFrom((uk.length >= 5 ? uk : [...tracked, ...(mine.get("plain") || [])]).map(sale), dates) };
    for (const [printing, list] of mine) if (printing !== "plain") by[printing] = weeklyFrom(list.map(sale), dates);
    const kept = Object.entries(by).filter(([, v]) => v);
    if (kept.length) out[id] = Object.fromEntries(kept);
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
  // Not swept: which versions there are, and no prices. We only know that much for English sets.
  if (!prices.length && !gauges.length && cardFromRow(row).language !== "English") return null;
  const versions = versionsOf({ set: row.expansion, row: { number: row.collector_number, rarity: same.rarity }, found: byPrinting(prices), guide: guide[0]?.pence ?? null,
    gauges: gauges.map((g) => ({ printing: g.printing, low: g.low_pence, high: g.high_pence, lists: g.lists })) });
  return { to: newest(prices), versions };
}
