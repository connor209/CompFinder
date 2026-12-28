import { ImageResponse } from "next/og";
import { unstable_cache } from "next/cache";
import { loadItemsById } from "@/lib/market/items";
import { loadSnapshot } from "@/lib/market/read";
import { buildPost, printedPath } from "@/lib/market/posts";
import { longDate, pctText, tone } from "@/lib/market/format";
import { fit } from "@/lib/share-card";
import { OG as C, OG_FACE, ogFonts } from "@/lib/og";
import { loadArt } from "@/lib/studio/art";
import { sideTrim } from "@/lib/studio/post";
import { Lockup, Mark } from "../../../../Brand";

/**
 * A market post as a picture: /post/2026-12-26/movers/portrait
 *
 * Also what a market page unfurls as (landscape). Always dated, never an
 * asking price. Reads a stored snapshot and nothing else; a
 * day or a kind we don't have is a 404, never a drawing with holes in it.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SHAPES = { landscape: [1200, 675, 1], portrait: [1080, 1350, 1.42], story: [1080, 1920, 1.5] };

const dayOf = unstable_cache(async (date) => {
  const s = await loadSnapshot(date);
  if (!s) throw new Error("no snapshot");
  return s;
}, ["market-day"], { revalidate: 3600, tags: ["market"] });

const missing = () => new Response("Not found", { status: 404 });
const row = { display: "flex", whiteSpace: "nowrap" };

export async function GET(request, { params }) {
  const { date, kind, shape } = await params;
  const size = Object.hasOwn(SHAPES, shape) ? SHAPES[shape] : null;
  if (!size || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return missing();
  // One address a picture, so a made-up query can't have it drawn again.
  if (request.nextUrl.search) return new Response(null, { status: 308, headers: { Location: request.nextUrl.pathname } });
  const post = await dayOf(date).then((s) => buildPost(s, kind)).catch(() => null);
  if (!post) return missing();
  const [W, H, k] = size;
  const px = (n) => Math.round(n * k);
  const wide = shape === "landscape";
  const side = (wide ? 56 : 40) + (shape === "story" ? 20 : sideTrim(size));
  // The scoreboard's rows are eras, and an era has no picture.
  const withArt = post.rows.some((r) => r.image);
  const artH = wide ? 72 : shape === "story" ? 178 : 158;
  const artW = Math.round(artH * 63 / 88);
  // The nightly item list has pictures the catalogue doesn't.
  const blank = withArt ? post.rows.filter((r) => !r.image && r.id).map((r) => r.id) : [];
  const extra = new Map(((blank.length && await loadItemsById(blank)) || []).map((x) => [x.id, x.image]));
  const art = withArt ? await Promise.all(post.rows.map((r) => loadArt(r.image || extra.get(r.id), artW))) : [];
  try {
    const img = new ImageResponse((
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: C.ground, color: C.ink, fontFamily: OG_FACE, fontWeight: 600, paddingTop: shape === "story" ? 220 : wide ? 38 : 60 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: `0 ${side}px` }}>
          <Lockup size={px(31)} />
          <div style={{ ...row, fontSize: px(18) }}>{longDate(post.asOf)}</div>
        </div>
        <div style={{ display: "flex", fontSize: px(post.title.length > 22 ? 41 : 52), fontWeight: 900, letterSpacing: px(-1.6), lineHeight: 1, padding: `${px(28)}px ${side}px 0` }}>{fit(post.title, 44)}</div>
        <div style={{ ...row, fontSize: px(19), color: C.soft, padding: `${px(8)}px ${side}px ${px(16)}px` }}>{fit(post.eyebrow, 52)}</div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: `0 ${side}px ${shape === "story" ? 220 : px(18)}px` }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between", borderTop: `${px(3.4)}px solid ${C.ink}` }}>
            {post.rows.map((r, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flex: 1, borderBottom: `2px solid ${C.line}` }}>
                {withArt && (art[i]
                  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
                  ? <img src={art[i]} width={artW} height={artH} style={{ borderRadius: artW * 0.046, transform: `rotate(${i % 2 ? 3 : -3}deg)`, objectFit: "cover", boxShadow: "0 10px 16px -6px rgba(10,15,25,.5)", marginLeft: 6, marginRight: px(16) }} />
                  : <div style={{ width: artW, height: artH, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: artW * 0.046, background: C.ink, transform: `rotate(${i % 2 ? 3 : -3}deg)`, marginLeft: 6, marginRight: px(16) }}><Mark width={artW * 0.6} /></div>)}
                <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                  <span style={{ ...row, fontSize: px(wide ? 27 : 27) }}>{fit(r.name, wide ? 34 : withArt ? 20 : 22)}</span>
                  <span style={{ ...row, fontSize: px(wide ? 17 : 16), color: C.soft }}>{fit(r.sub, wide ? 72 : withArt ? 31 : 44)}</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                  <span style={{ ...row, fontSize: px(34), fontWeight: 900, letterSpacing: px(-.8), lineHeight: 1.1, color: r.doubt || tone(r.pct) === "flat" ? C.ink : C[tone(r.pct)] }}>{r.pct == null ? r.left : pctText(r.pct)}</span>
                  {r.pct != null && <span style={{ ...row, fontSize: px(17), color: C.soft }}>{r.left}</span>}
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: px(11), fontSize: px(15), color: C.soft }}>
            <span style={row}>Cardmarket averages, in pounds. Not advice.</span>
            <span style={{ ...row, fontSize: px(19), fontWeight: 900, background: C.ink, color: C.ground, padding: `${px(1)}px ${px(8)}px ${px(4)}px` }}>{printedPath(post.path)}</span>
          </div>
        </div>
      </div>
    ), { width: W, height: H, ...(await ogFonts()) });
    // Read to the end here: Satori fails while streaming, past any catch.
    return new Response(Buffer.from(await img.arrayBuffer()), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
  } catch (err) {
    console.error("post image:", err);
    return missing();
  }
}
