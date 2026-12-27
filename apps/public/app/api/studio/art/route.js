import { studioRefusal } from "@/lib/studio/gate";
import { readPost } from "@/lib/studio/store";
import { loadArt } from "@/lib/studio/art";

/**
 * One picture off a saved post, from our own address: a browser won't let a
 * canvas be made into a video once it has another site's picture on it.
 *
 * It takes a post and a place in it, never a web address, and fetches through
 * loadArt() like everything else, so there is nothing here to proxy with.
 */
export const runtime = "nodejs";
export const maxDuration = 30;
const missing = () => new Response("Not found", { status: 404 });

export async function GET(request) {
  const no = await studioRefusal();
  if (no) return no;
  const p = request.nextUrl.searchParams, n = p.get("n");
  if (!/^\d{1,2}$/.test(n || "")) return missing();
  const post = await readPost(p.get("code"));
  const [, type, data] = /^data:(image\/(?:png|jpeg));base64,(.+)$/.exec((await loadArt(post?.items[Number(n)]?.image, 600)) || "") || [];
  if (!data) return missing();
  return new Response(Buffer.from(data, "base64"), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
