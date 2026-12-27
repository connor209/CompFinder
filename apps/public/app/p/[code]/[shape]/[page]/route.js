import { readPost } from "@/lib/studio/store";
import { SHAPES, pagesOf } from "@/lib/studio/post";
import { drawPost } from "../../../draw";

/** A saved post as a picture: /p/gengar/portrait/1.png. Reads what was saved and nothing else. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
const missing = () => new Response("Not found", { status: 404 });

export async function GET(request, { params }) {
  const { code, shape, page } = await params;
  const n = /^(\d{1,2})\.png$/.exec(page)?.[1];
  if (!n || !Object.hasOwn(SHAPES, shape)) return missing();
  const post = await readPost(code);
  if (!post || Number(n) < 1 || Number(n) > pagesOf(post).length) return missing();
  // Drawing takes seconds, and a shared cache keys on the whole address. So
  // there is one address per version, and anything else is sent to it.
  const v = `?v=${Date.parse(post.updatedAt) || 0}`;
  if (request.nextUrl.search !== v) return new Response(null, { status: 307, headers: { Location: `/p/${code}/${shape}/${n}.png${v}`, "Cache-Control": "public, max-age=60" } });
  try {
    const png = await drawPost(post, shape, Number(n));
    return new Response(png, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600, s-maxage=31536000" } });
  } catch (err) {
    console.error("post picture:", err);
    return missing();
  }
}
