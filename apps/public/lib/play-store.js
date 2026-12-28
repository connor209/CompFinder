/** Reads the day's Higher or Lower. Never picks one and never looks up a price: see play-pick.js. */
import { createPublicClient } from "./supabase.js";
import { PLAY_ROW } from "./set-board-store.js";
import { gameOn } from "./play.js";

/** The game, or null when there isn't one. Throws when it can't be read, so a blip is never kept as "no game". */
export async function loadGame(day) {
  const { data, error } = await createPublicClient().from("post_facets").select("payload").eq("id", PLAY_ROW).abortSignal(AbortSignal.timeout(6000)).maybeSingle();
  if (error) throw new Error(`play: ${error.message}`);
  return gameOn(data?.payload, day);
}
