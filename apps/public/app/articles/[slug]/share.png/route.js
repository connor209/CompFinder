import { ImageResponse } from "next/og";
import { Lockup } from "@/app/Brand";
import { findArticle } from "@/lib/articles";
import { OG, OG_FACE, ogFonts } from "@/lib/og";
import { signedIn } from "@/lib/studio/gate";
import { fullDate } from "@/lib/upcoming";

/** What a link to an article unfurls as: its title and its date. */
export const runtime = "nodejs";

export async function GET(request, { params }) {
  const a = findArticle((await params).slug, { drafts: await signedIn() });
  if (!a) return new Response("Not found", { status: 404 });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, background: OG.ground, color: OG.ink, fontFamily: OG_FACE }}>
        <Lockup size={44} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: a.title.length > 50 ? 72 : 88, fontWeight: 900, letterSpacing: -2.4, lineHeight: 1.05 }}>{a.title}</div>
          <div style={{ display: "flex", marginTop: 24, fontSize: 31, fontWeight: 600, color: OG.soft }}>{a.standfirst}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 27, fontWeight: 600 }}><span>lastcomp.co.uk</span><span>{fullDate(a.date)}</span></div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "private, no-store" }, ...(await ogFonts()) }
  );
}
