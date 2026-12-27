import { snapshot } from "../market/cached";
import { postsFor, slotTime } from "@/lib/market/posts";
import { listPosts } from "@/lib/studio/store";
import { captions, picturePath } from "@/lib/studio/post";
import { siteUrl } from "@/lib/indexing";

/**
 * Today's posts as RSS, each appearing when its slot comes round, and any
 * Studio post when the time it was given does. A scheduler
 * (Buffer, Make, Zapier) can watch this and post the picture and caption, so
 * posting needs no social account's keys anywhere near this site.
 */
export const dynamic = "force-dynamic";
const esc = (s) => String(s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]);

export async function GET() {
  const s = await snapshot();
  const base = siteUrl();
  const now = Date.now();
  // A stale snapshot posts nothing: Monday's list on a Thursday is wrong twice.
  const today = new Date(now).toISOString().slice(0, 10);
  // Two days, so a scheduler that was down catches up and an old post never comes back.
  const made = ((await listPosts(48)) || []).filter((p) => p.feedAt && Date.parse(p.feedAt) <= now && now - Date.parse(p.feedAt) < 2 * 86400000)
    .sort((a, b) => Date.parse(b.feedAt) - Date.parse(a.feedAt))
    .map((p) => `<item><title>${esc(p.title)}</title><link>${esc(`${base}/p/${p.code}`)}</link><guid isPermaLink="false">p-${esc(p.code)}</guid><pubDate>${new Date(p.feedAt).toUTCString()}</pubDate><description>${esc(captions(p).instagram)}</description><enclosure url="${esc(base + picturePath(p))}" type="image/png" length="0"/></item>`);
  const items = (s && Date.parse(today) - Date.parse(s.asOf) <= 86400000 ? postsFor(s, today) : [])
    .filter((x) => x.post && slotTime(x.date, x.slot).getTime() <= now).reverse()
    .map(({ date, slot, post }) => `<item><title>${esc(post.hook)}</title><link>${esc(base + post.path)}</link><guid isPermaLink="false">${date}-${post.kind}</guid><pubDate>${slotTime(date, slot).toUTCString()}</pubDate><description>${esc(post.captions.long)}</description><enclosure url="${esc(`${base}/post/${post.asOf}/${post.kind}/portrait`)}" type="image/png" length="0"/></item>`);
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Last Comp market posts</title><link>${base}/market</link><description>What moved in Pokémon cards today.</description>${[...made, ...items].join("")}</channel></rss>`,
    { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=60, s-maxage=300" } });
}
