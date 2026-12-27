import { ImageResponse } from "next/og";
import { unstable_cache } from "next/cache";
import { loadSnapshot } from "@/lib/market/read";
import { buildPost } from "@/lib/market/posts";
import { longDate, pctText, tone } from "@/lib/market/format";
import { fit } from "@/lib/share-card";
import { OG as C, grandstander, ogFonts } from "@/lib/og";
import { Lockup } from "../../../../Maggie";

/**
 * A market post as a picture: /post/2026-12-26/movers/portrait
 *
 * Also what a market page unfurls as (landscape). Always dated, never an
 * asking price, no card artwork. Reads a stored snapshot and nothing else; a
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

export async function GET(_request, { params }) {
  const { date, kind, shape } = await params;
  const size = Object.hasOwn(SHAPES, shape) ? SHAPES[shape] : null;
  if (!size || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return missing();
  const post = await dayOf(date).then((s) => buildPost(s, kind)).catch(() => null);
  if (!post) return missing();
  const [W, H, k] = size;
  const px = (n) => Math.round(n * k);
  const wide = shape === "landscape";
  const data = await grandstander();
  const side = wide ? 56 : 60;
  try {
    const img = new ImageResponse((
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: C.ground, color: C.ink, fontFamily: "Grandstander", paddingTop: shape === "story" ? 220 : wide ? 34 : 56 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: `0 ${side}px` }}>
          <Lockup size={px(32)} />
          <div style={{ ...row, fontSize: px(19) }}>{longDate(post.asOf)}</div>
        </div>
        <div style={{ display: "flex", fontSize: px(post.title.length > 22 ? 41 : 52), lineHeight: 1, padding: `${px(22)}px ${side}px 0` }}>{fit(post.title, 44)}</div>
        <div style={{ ...row, fontSize: px(20), padding: `${px(6)}px ${side}px ${px(14)}px` }}>{fit(post.eyebrow, 52)}</div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, background: C.sheet, borderRadius: `${px(40)}px ${px(40)}px 0 0`, padding: `${px(10)}px ${side}px ${shape === "story" ? 220 : px(16)}px` }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
            {post.rows.map((r, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: `${i ? 2 : 0}px solid ${C.line}`, padding: `${px(wide ? 8 : post.rows.length < 5 ? 26 : 17)}px 0` }}>
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ ...row, fontSize: px(wide ? 27 : 29) }}>{fit(r.name, wide ? 34 : 22)}</span>
                  <span style={{ ...row, fontSize: px(17), color: C.soft }}>{fit(r.sub, wide ? 78 : 44)}</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                  <span style={{ ...row, fontSize: px(34), lineHeight: 1.1, color: r.doubt || tone(r.pct) === "flat" ? C.ink : C[tone(r.pct)] }}>{r.pct == null ? r.left : pctText(r.pct)}</span>
                  {r.pct != null && <span style={{ ...row, fontSize: px(17), color: C.soft }}>{r.left}</span>}
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", paddingTop: px(10), fontSize: px(15), color: C.soft }}>
            <span style={row}>Cardmarket averages, in pounds. Not advice.</span><span style={{ ...row, color: C.ink }}>lastcomp.co.uk</span>
          </div>
        </div>
      </div>
    ), { width: W, height: H, ...ogFonts(data) });
    // Read to the end here: Satori fails while streaming, past any catch.
    return new Response(Buffer.from(await img.arrayBuffer()), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
  } catch (err) {
    console.error("post image:", err);
    return missing();
  }
}
