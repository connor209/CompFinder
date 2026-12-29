/**
 * The nights Cardmarket's prices were saved whole, oldest first. A run that was
 * stopped partway leaves a day with only some of the cards on it, and comparing
 * against one makes moves up. Read off 200 of the cards spread across the list.
 */
import { wholeDays } from "../../apps/public/lib/market/signals.js";
import { chunks, pool } from "./rest.mjs";

export async function savedDays(call, ids, { sample = 200 } = {}) {
  const sorted = [...ids].sort((a, b) => a - b), step = Math.max(1, sorted.length / sample), counts = new Map();
  const some = [...new Set(Array.from({ length: Math.min(sample, sorted.length) }, (_, i) => sorted[Math.floor(i * step)]))];
  // Five cards at a time keeps every answer under PostgREST's 1,000 rows.
  await pool(chunks(some, 5), 6, async (five) => {
    for (const r of await call(`cm_price_history?select=as_of&cardmarket_id=in.(${five})&order=as_of.asc&limit=1000`)) counts.set(r.as_of, (counts.get(r.as_of) || 0) + 1);
  });
  const whole = wholeDays(counts), short = [...counts.keys()].filter((d) => !whole.has(d)).sort();
  if (short.length) console.log(`only partly saved, so not compared against: ${short.join(", ")}`);
  return [...whole].sort();
}
