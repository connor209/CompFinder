import { unstable_cache } from "next/cache";
import { loadSnapshot } from "@/lib/market/read";
import { loadSoldBoards } from "@/lib/set-board-store";

/**
 * Today's boards, read once every ten minutes however many pages ask.
 * A failed read throws inside the cache so that "nothing" is never the thing
 * remembered, and comes out here as null.
 */
const read = unstable_cache(async () => {
  const s = await loadSnapshot();
  if (!s) throw new Error("no market snapshot");
  return s;
}, ["market-snapshot"], { revalidate: 600, tags: ["market"] });

export async function snapshot() {
  try { return await read(); } catch { return null; }
}

const readSold = unstable_cache(loadSoldBoards, ["sold-boards"], { revalidate: 600, tags: ["market"] });

/** The front page's chart, off eBay UK sold prices, or null. */
export async function soldBoards() {
  try { return await readSold(); } catch (err) { console.error(err?.message); return null; }
}
