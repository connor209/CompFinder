import { boardImage } from "@/lib/og-board";
import { setShareFields } from "@/lib/set-share";
import { loadSetCards, findSet } from "@/lib/card-page";

/**
 * What a link to a set page unfurls as in Discord, WhatsApp or a Facebook
 * group — the places a set link actually gets posted.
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

export async function GET(request, { params }) {
  const { slug } = await params;
  // A slug we don't publish has no page either, so nothing advertises this
  // image — but the URL is guessable and must not reach Supabase.
  if (!findSet(slug)) return new Response("Not found", { status: 404 });

  let set;
  try {
    set = await loadSetCards(slug);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  if (!set || !set.cards.length) return new Response("Not found", { status: 404 });

  const fields = setShareFields({ set, cards: set.cards, now: new Date() });
  // Nothing priced yet is a real state and not a picture: rows would be empty
  // and the image would say only that we have heard of the set. The page falls
  // back to the plain link, which is what it had before this existed.
  if (!fields.rows.length) return new Response("Not found", { status: 404 });

  return await settled(await boardImage(fields), {
    // An hour at the edge. The numbers only move when the warmer runs, and a
    // set link doing the rounds in a group is one render rather than hundreds.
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
    console.error("set share.png: could not draw the set image", err);
    return new Response("Not found", { status: 404 });
  }
}
