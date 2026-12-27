/**
 * Each card's highest and lowest price in the history we keep, for the "Then
 * and now" post. Server only.
 *
 * We keep 120 days, so nothing here is ever an all-time high or low, and the
 * words say the date it was. One odd week isn't a high: a day only counts when
 * Cardmarket's slower trend was in the same place.
 */
import { createPublicClient } from "../supabase.js";
import { loadRate } from "../market/read.js";
import { FORMATS } from "./post.js";

const MIN_DAYS = 14;

/** { high: { pence, at }, low: { pence, at } }, or null without enough history. Pure. */
export function swingOf(rows, rate) {
  const good = rows.filter((r) => Number(r.avg7) > 0 && Number(r.trend) > 0 && r.avg7 / r.trend > 0.75 && r.avg7 / r.trend < 1.35);
  if (good.length < MIN_DAYS) return null;
  const at = (r) => ({ pence: Math.round(r.avg7 * rate * 100), at: r.as_of });
  const by = [...good].sort((a, b) => a.avg7 - b.avg7);
  return { high: at(by.at(-1)), low: at(by[0]) };
}

/** Map(id -> swing or null). An id that couldn't be read is left out: that isn't "no history". */
export async function loadSwings(ids) {
  const out = new Map(), db = createPublicClient(), rate = await loadRate(db);
  await Promise.all(ids.slice(0, FORMATS.swing.max).map(async (id) => {
    const { data, error } = await db.from("cm_price_history").select("as_of,avg7,trend").eq("cardmarket_id", id).order("as_of", { ascending: false }).limit(200);
    if (error) console.error("price swings:", error.message);
    else out.set(id, swingOf(data || [], rate));
  }));
  return out;
}
