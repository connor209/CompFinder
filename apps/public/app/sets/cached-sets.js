import { unstable_cache } from "next/cache";
import { loadAllSets } from "@/lib/card-page";
import { loadPublishedSums } from "@/lib/set-board-store";

/**
 * The hourly read behind /sets until the set list is built.
 *
 * loadAllSets prices all 455 published cards from cache — the heaviest read on
 * the site — and the numbers only move when the warmer runs, weekly. So it
 * happens once an hour and the page, the unfurl image and every visitor in
 * between are served from that one read. Costs no SoldComps requests.
 *
 * In app/ rather than lib/ for the same reason the card page's cachedServerCard
 * is: lib/card-page.js is imported by the check scripts under bare node, where
 * next/cache does not resolve at all.
 *
 * ONE definition rather than an unstable_cache in each caller. Two would share
 * a cache entry only by both happening to pass the same key parts, and the
 * failure if they drifted is invisible — just twice the reads, quietly.
 */
export const cachedAllSets = unstable_cache(() => loadAllSets(), ["all-sets"], {
  revalidate: 3600,
  tags: ["soldcomps-cache"]
});

/**
 * What /grading and /receipts add up, written each morning by
 * scripts/build-set-boards.mjs. Doing it on a visit ran past loadAllSets' time
 * limit, and /receipts said "we can't add this up" to everybody: half a total
 * isn't one. Until the job has run once, the old way still answers.
 */
const sums = unstable_cache(async () => { const v = await loadPublishedSums(); if (!v) throw new Error("not written yet"); return v; }, ["published-sums"], { revalidate: 3600, tags: ["soldcomps-cache"] });
export async function publishedSums() {
  try { return await sums(); } catch (err) { console.error("published sums:", err?.message); return await cachedAllSets(); }
}

export default cachedAllSets;
