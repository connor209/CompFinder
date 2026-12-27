import { boardImage } from "@/lib/og-board";
import { setsShareFields } from "@/lib/set-share";
import { cachedAllSets } from "../cached-sets";
import { hubView } from "@/lib/card-page";

/**
 * What a link to /sets unfurls as — the board of boards.
 *
 * This is the link worth posting: "most valuable Pokémon cards" is a far
 * broader thing to say in a group than any single set, and the hub is the page
 * that answers it. Same ground, same faces and the same standing rules as the
 * card and set images — sold figures only, always dated.
 *
 * GET ONLY, and that is the difference from the card image. That one answers
 * to a POST as well, because the Save-image button hands it figures for a card
 * nobody publishes. A set is always one of ours, its prices are always already
 * in the cache, and there is no client here holding numbers we don't. So there
 * is nothing to accept from a caller, and nothing accepted.
 *
 * IT READS THE CACHE AND NEVER FILLS IT. The standing rule: a crawler must
 * never cost a SoldComps request, and an unfurler is a crawler. loadSetCards
 * is one catalogue read and one cache read for the whole set — the same two
 * the page itself does, so an unfurl costs no more than a visit.
 *
 * 404 RATHER THAN THROW, for the reason the card route learned: an unfurler
 * caches a 500 and the link then stays plain long after Supabase has
 * recovered, where a 404 is simply asked again next time.
 */
export const runtime = "nodejs";
// Same reason as the page: a route handler with no dynamic segment is a
// static candidate, and this one reads a database at request time.
export const dynamic = "force-dynamic";
// Headroom over loadAllSets' own 7s budget: the budget is what keeps a slow
// read from reaching this limit, and this is what keeps the budget from being
// the thing that decides the page.
export const maxDuration = 30;

export async function GET() {
  let sets;
  try {
    sets = hubView(await cachedAllSets()).sets;
  } catch {
    return new Response("Not found", { status: 404 });
  }
  if (!sets || !sets.length) return new Response("Not found", { status: 404 });

  const fields = setsShareFields({ sets, now: new Date() });
  // Nothing priced anywhere is a real state and not a picture. The page falls
  // back to the plain link, which is what it had before this existed.
  if (!fields.rows.length) return new Response("Not found", { status: 404 });

  return await settled(await boardImage(fields), {
    // An hour at the edge — and the read behind it is the heaviest on the
    // site, so this one matters more than the per-set image's.
    "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400"
  });
}

/**
 * Read the ImageResponse to completion so a failure is catchable.
 *
 * Satori raises while the body is being PIPED rather than when ImageResponse
 * is constructed, so a try/catch around the constructor sees nothing and the
 * connection dies mid-response. The card route learned this the expensive way;
 * there is no art on this image to blame, which makes it less likely rather
 * than impossible — a long name in an unexpected script would do it.
 */
async function settled(response, headers) {
  try {
    const buf = Buffer.from(await response.arrayBuffer());
    return new Response(buf, { status: 200, headers: { "Content-Type": "image/png", ...headers } });
  } catch (err) {
    console.error("sets share.png: could not draw the set image", err);
    return new Response("Not found", { status: 404 });
  }
}
