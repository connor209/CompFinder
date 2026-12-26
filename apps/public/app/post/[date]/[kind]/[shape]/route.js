import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { unstable_cache } from "next/cache";
import { loadSnapshot } from "@/lib/market/read";
import { buildPost } from "@/lib/market/posts";
import { longDate, pctText, tone } from "@/lib/market/format";
import { fit } from "@/lib/share-card";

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
const C = { ground: "#0B1011", panel: "#141B1D", line: "#232F2D", ink: "#E9F1EF", soft: "#9BAEAD", faint: "#7F9293", accent: "#2BBAA6", up: "#33C486", down: "#E07B6C", flat: "#9BAEAD" };

const dayOf = unstable_cache(async (date) => {
  const s = await loadSnapshot(date);
  if (!s) throw new Error("no snapshot");
  return s;
}, ["market-day"], { revalidate: 3600, tags: ["market"] });

let font;
async function archivo() {
  if (font === undefined) font = await readFile(join(process.cwd(), "assets", "Archivo-Expanded-800.ttf")).catch(() => null);
  return font;
}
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
  const data = await archivo();
  try {
    const img = new ImageResponse((
      <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: C.ground, color: C.ink, fontFamily: "Archivo", padding: `${shape === "story" ? 230 : wide ? 46 : 74}px ${wide ? 56 : 64}px`, borderTop: `10px solid ${C.accent}` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ ...row, fontSize: px(26), textTransform: "uppercase" }}><span>Last</span><span style={{ color: C.accent }}>Comp</span></div>
          <div style={{ ...row, fontSize: px(17), color: C.soft }}>{longDate(post.asOf)}</div>
        </div>
        <div style={{ ...row, fontSize: px(17), color: C.accent, marginTop: px(24), textTransform: "uppercase", letterSpacing: 1 }}>{fit(post.eyebrow, 52)}</div>
        <div style={{ display: "flex", fontSize: px(post.title.length > 22 ? 36 : 46), lineHeight: 1.05, marginTop: px(6), textTransform: "uppercase" }}>{fit(post.title, 44)}</div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center", marginTop: px(10) }}>
          {post.rows.map((r, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: i ? `1px solid ${C.line}` : "0px solid transparent", padding: `${px(wide ? 9 : post.rows.length < 5 ? 30 : shape === "story" ? 25 : 20)}px 0` }}>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ ...row, fontSize: px(wide ? 26 : 28) }}>{fit(r.name, wide ? 34 : 20)}</span>
                <span style={{ ...row, fontSize: px(15), color: C.faint, marginTop: 2 }}>{fit(r.sub, wide ? 78 : 44)}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                <span style={{ ...row, fontSize: px(32), color: r.doubt ? C.soft : C[tone(r.pct)] }}>{r.pct == null ? r.left : pctText(r.pct)}</span>
                {r.pct != null && <span style={{ ...row, fontSize: px(15), color: C.soft, marginTop: 2 }}>{r.left}</span>}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", borderTop: `1px solid ${C.line}`, paddingTop: px(14), fontSize: px(14), color: C.faint }}>
          <span style={row}>Cardmarket averages, in pounds. Not advice.</span><span style={{ ...row, color: C.accent }}>lastcomp.co.uk</span>
        </div>
      </div>
    ), { width: W, height: H, ...(data ? { fonts: [{ name: "Archivo", data, style: "normal", weight: 800 }] } : {}) });
    // Read to the end here: Satori fails while streaming, past any catch.
    return new Response(Buffer.from(await img.arrayBuffer()), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
  } catch (err) {
    console.error("post image:", err);
    return missing();
  }
}
