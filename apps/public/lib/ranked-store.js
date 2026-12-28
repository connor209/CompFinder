import { unstable_cache } from "next/cache";
import { cache } from "react";
import { loadRankedCards } from "./set-board-store.js";

const read = unstable_cache(loadRankedCards, ["ranked-cards"], { revalidate: 3600, tags: ["soldcomps-cache"] });

/** The ranked cards, or null when they can't be read. null is not "none": see cardPageDirectives. */
export const rankedCards = cache(async () => {
  try { return await read(); } catch (err) { console.error("ranked cards:", err?.message); return null; }
});
