/**
 * "The receipts": across every card we publish, how many eBay results a price
 * looked at, how many it counted, and why the rest were left out.
 *
 * Added up from the same priceCard() answer each card page shows, on the hourly
 * read /grading already makes, so it can't disagree with a card page and never
 * costs a lookup. A sale can turn up in two cards' searches and is counted in
 * each, so these are results looked at, never "sales", and the page says so.
 *
 * Pure and server-safe.
 */
import { labelFor } from "./exclusions.js";

/** Fewer cards than this and it isn't a picture of anything yet. */
export const MIN_CARDS = 200;
export const TOP_CARDS = 5;

/** One card's share of it, or null when nothing came back for it. */
export function receiptRow(card, priced, asOf) {
  const counted = priced?.rec?.included?.length ?? 0, out = priced?.excludedComps || [];
  if (!priced || counted + out.length === 0) return null;
  const why = {};
  for (const c of out) { const label = labelFor(c.exclusionReason || "other"); why[label] = (why[label] || 0) + 1; }
  return { ...card, asOf, counted, left: out.length, why };
}

export function receiptsBoard(result) {
  const rows = Array.isArray(result?.receipts) ? result.receipts : [];
  const sum = (k) => rows.reduce((t, r) => t + r[k], 0), counted = sum("counted"), left = sum("left"), why = new Map();
  for (const r of rows) for (const [label, n] of Object.entries(r.why)) why.set(label, (why.get(label) || 0) + n);
  const dates = rows.map((r) => r.asOf).filter(Boolean).sort();
  return {
    // Half a read is half a total, so it waits for a whole one.
    ready: rows.length >= MIN_CARDS && result.complete === true,
    cards: rows.length, counted, left, looked: counted + left,
    reasons: [...why].map(([label, n]) => ({ label, n, share: n / left })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)),
    top: [...rows].sort((a, b) => b.counted + b.left - a.counted - a.left || a.id - b.id).slice(0, TOP_CARDS),
    from: dates[0] || null, to: dates.at(-1) || null
  };
}
