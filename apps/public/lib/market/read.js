/**
 * Database reads for the market pages, the wishlist and the price chart.
 *
 * Every one degrades. Migration 052 is applied by hand and the build runs once
 * a day, so "no snapshot yet" is an ordinary answer and never an error page.
 * None of this can reach SoldComps.
 */
import { keptBands } from "../card-condition.js";
import { keptConditions } from "../condition-store.js";
import { weeksToDraw } from "../sold-weekly.js";
import { loadSoldWeekly, loadVersionsFor } from "../printings-store.js";
import { createPublicClient, createServiceClient } from "../supabase.js";
import { cardFromRow, queryForCard } from "../card-query.js";
import { selectCatalog } from "../catalog-select.js";
import { cacheKeyFor } from "../cache-key.js";
import { DEFAULT_SOLD_WINDOW } from "../windows.js";
import { priceCard } from "../price.js";
import { conditionBands } from "../condition.js";
import { settingsForCard } from "../settings.js";
import { buildCompTokens } from "../tokens.js";
import { guideEur } from "./build.js";

const FALLBACK_RATE = 0.85;
const DAY = 86400000;
export const CARD_COLUMNS = "cardmarket_id,q,name,number,set_name,set_slug,rarity,image,artist,artist_slug,lane,pence,week_pct,month_pct,quarter_pct,as_of";

/** The newest day's boards, or null. */
export async function loadSnapshot(date = null) {
  try {
    let q = createPublicClient().from("market_snapshots").select("as_of,payload");
    q = date ? q.eq("as_of", date) : q.order("as_of", { ascending: false }).limit(1);
    const { data, error } = await q.maybeSingle();
    if (error) { console.error("market snapshot:", error.message); return null; }
    return data?.payload || null;
  } catch (err) {
    console.error("market snapshot:", err?.message);
    return null;
  }
}

/** A page number past the last one is an empty page. PostgREST calls it an error. */
export const pastTheEnd = (error) => error?.code === "PGRST103";

/** Cards for the lists: { rows, total }, or null when the table can't be read. */
export async function loadCards({ lane, artist, set, min, max, q, sort = "value", page = 1, size = 48 } = {}) {
  try {
    let query = createPublicClient().from("market_cards").select(CARD_COLUMNS, { count: "exact" });
    if (lane) query = query.eq("lane", lane);
    if (artist) query = query.eq("artist_slug", artist);
    if (set) query = query.eq("set_slug", set);
    if (min) query = query.gte("pence", min);
    if (max) query = query.lte("pence", max);
    for (const word of String(q || "").split(/\s+/).map((w) => w.replace(/[%_*,()\\]/g, "")).filter(Boolean).slice(0, 5)) {
      query = query.ilike("name", `%${word}%`);
    }
    const [col, ascending] = { value: ["pence", false], cheap: ["pence", true], up: ["month_pct", false], down: ["month_pct", true] }[sort] || ["pence", false];
    if (col === "month_pct") query = query.not("month_pct", "is", null);
    const { data, error, count } = await query.order(col, { ascending }).order("cardmarket_id").range((page - 1) * size, page * size - 1);
    if (pastTheEnd(error)) return { rows: [], total: 0 };
    if (error) { console.error("market cards:", error.message); return null; }
    // Empty with nothing asked for is a table that hasn't been filled yet, not "no cards match".
    if (!count && ![lane, artist, set, min, max, q].some(Boolean) && sort === "value") return null;
    return { rows: (data || []).map(shape), total: count || 0 };
  } catch (err) {
    console.error("market cards:", err?.message);
    return null;
  }
}

function shape(r) {
  const n = (v) => (v == null ? null : Number(v));
  return { id: r.cardmarket_id, q: r.q, name: r.name, number: r.number, set: r.set_name, image: r.image, artist: r.artist,
    artistSlug: r.artist_slug, lane: r.lane, pence: r.pence, week: n(r.week_pct), month: n(r.month_pct) };
}

export async function loadRate(db) {
  const { data } = await db.from("fx_rates").select("rate").eq("pair", "EURGBP").maybeSingle();
  return Number(data?.rate) || FALLBACK_RATE;
}

const toPence = (eur, rate) => (Number(eur) > 0 ? Math.round(Number(eur) * rate * 100) : null);

/** One card's guide price and its history, oldest first. */
export async function loadHistory(id) {
  const db = createPublicClient();
  const [now, past, rate] = await Promise.all([
    db.from("cm_price_latest").select("as_of,avg7,avg30,trend,low").eq("cardmarket_id", id).maybeSingle(),
    // Newest first with a cap, so a long history loses its oldest end and
    // never today's.
    db.from("cm_price_history").select("as_of,avg7").eq("cardmarket_id", id).order("as_of", { ascending: false }).limit(400),
    loadRate(db)
  ]);
  if (now.error || past.error) throw new Error((now.error || past.error).message);
  if (!now.data) return null;
  const points = (past.data || []).reverse().map((r) => ({ date: r.as_of, pence: toPence(r.avg7, rate) })).filter((p) => p.pence);
  return { asOf: now.data.as_of, pence: toPence(guideEur(now.data), rate), lowPence: toPence(now.data.low, rate), points };
}

/**
 * Current figures for a list of cards somebody is keeping.
 *
 * Two prices, never blended: what it sells for on eBay UK where a search has
 * already paid for that answer, and the guide figure everywhere else. The
 * caller says which one it is showing.
 */
export async function loadHoldingsData(ids) {
  const db = createPublicClient();
  const [cat, guide, moves, rate] = await Promise.all([
    selectCatalog((columns) => db.from("card_catalog").select(columns).in("cardmarket_id", ids)),
    db.from("cm_price_latest").select("cardmarket_id,as_of,avg7,avg30,trend").in("cardmarket_id", ids),
    db.from("market_cards").select("cardmarket_id,week_pct,month_pct").in("cardmarket_id", ids),
    loadRate(db)
  ]);
  if (cat.error) throw new Error(cat.error.message);
  const g = new Map((guide.data || []).map((r) => [r.cardmarket_id, r]));
  // Missing before migration 052: the moves are blank and nothing else is.
  const m = new Map((moves.data || []).map((r) => [r.cardmarket_id, r]));
  const cards = (cat.data || []).map((row) => ({ ...cardFromRow(row) })).map((c) => ({ ...c, q: queryForCard(c) }));

  const sold = new Map();
  try {
    const service = createServiceClient();
    const since = new Date(Date.now() - 35 * DAY).toISOString();
    const keys = new Map(cards.map((c) => [cacheKeyFor(c.q, true, DEFAULT_SOLD_WINDOW), c]));
    const list = [...keys.keys()];
    for (let i = 0; i < list.length; i += 20) {
      const { data } = await service.from("soldcomps_cache").select("cache_key,payload,fetched_at").in("cache_key", list.slice(i, i + 20)).gte("fetched_at", since);
      const kept = await keptConditions(service, (data || []).map((row) => keys.get(row.cache_key)?.q).filter(Boolean));
      for (const row of data || []) {
        const c = keys.get(row.cache_key);
        const p = c && priceCard(c, row.payload?.comps || []);
        const picked = p && keptBands(kept.get(c.q), p.pence), by = picked || (p?.rec && conditionBands(p.rec.included, settingsForCard(c), buildCompTokens({ name: c.name, number: c.number }, c.q), c.number, c.set));
        if (p && p.pence != null && p.used >= 3) sold.set(c.id, { pence: p.pence, used: p.used, uk: p.ukLeads, at: row.fetched_at, nmPence: by?.nmPence ?? null, playedPence: by?.playedPence ?? null });
      }
    }
  } catch { /* no service key: guide figures only */ }

  const pct = (v) => (v == null ? null : Number(v));
  const list = cards.map((c) => ({
    id: c.id, q: c.q, name: c.name, number: c.number, set: c.set, image: c.image,
    guidePence: toPence(guideEur(g.get(c.id)), rate), guideAt: g.get(c.id)?.as_of || null,
    soldPence: sold.get(c.id)?.pence ?? null, soldUsed: sold.get(c.id)?.used ?? 0, soldUk: !!sold.get(c.id)?.uk,
    nmPence: sold.get(c.id)?.nmPence ?? null, playedPence: sold.get(c.id)?.playedPence ?? null,
    week: pct(m.get(c.id)?.week_pct), month: pct(m.get(c.id)?.month_pct)
  }));
  // Adds to the list, so failing to read it leaves the prices above as they were.
  let versions = new Map();
  try { versions = await loadVersionsFor(list); } catch (err) { console.error("versions:", err?.message); }
  return list.map((c) => {
    const vs = versions.get(c.id) || null, plain = vs?.find((v) => v.printing === "plain");
    return { ...c, versions: vs, ...(c.soldPence == null && plain?.pence ? { soldPence: plain.pence, soldUsed: plain.used, soldUk: true } : {}) };
  });
}

/**
 * Weekly prices for a list of cards: { dates, series: { id: [pence|null] } } is the
 * guide, and `sold` is { id: { plain, reverse, ... } } off eBay UK sales.
 */
export async function loadWeekly(ids, weeks = weeksToDraw()) {
  const db = createPublicClient();
  const { data: newest } = await db.from("cm_price_latest").select("as_of").in("cardmarket_id", ids).order("as_of", { ascending: false }).limit(1).maybeSingle();
  const rate = await loadRate(db);
  const dates = Array.from({ length: weeks }, (_, i) => new Date(Date.parse(newest?.as_of || new Date().toISOString().slice(0, 10)) - (weeks - 1 - i) * 7 * DAY).toISOString().slice(0, 10));
  const series = Object.fromEntries(ids.map((id) => [id, dates.map(() => null)]));
  for (let i = 0; i < ids.length; i += 50) {
    const { data, error } = await db.from("cm_price_history").select("cardmarket_id,as_of,avg7").in("cardmarket_id", ids.slice(i, i + 50)).in("as_of", dates);
    if (error) throw new Error(error.message);
    for (const r of data || []) series[r.cardmarket_id][dates.indexOf(r.as_of)] = toPence(r.avg7, rate);
  }
  let sold = {};
  try { sold = await loadSoldWeekly(ids, dates); } catch (err) { console.error("weekly sales:", err?.message); }
  return { dates, series, sold };
}

/** "1,2,3" → up to `max` whole ids. */
export function parseIds(text, max = 60) {
  return [...new Set(String(text || "").split(",").map(Number).filter((n) => Number.isSafeInteger(n) && n > 0))].slice(0, max);
}

export default { loadSnapshot, loadCards, loadHistory, loadHoldingsData, loadWeekly, parseIds };
