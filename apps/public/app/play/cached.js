import { unstable_cache } from "next/cache";
import { cache } from "react";
import { londonDay } from "@/lib/play";
import { loadGame } from "@/lib/play-store";

// The day is an argument, so it is part of the key: midnight never serves yesterday's.
const read = unstable_cache(loadGame, ["play"], { revalidate: 600 });

/** Today's game, or null. A page about a game must not fall over because a read did. */
export const todaysGame = cache(async () => {
  try { return await read(londonDay()); } catch (err) { console.error("play:", err?.message); return null; }
});
