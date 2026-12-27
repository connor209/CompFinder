import { unstable_cache } from "next/cache";
import { loadSnapshot } from "@/lib/market/read";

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
