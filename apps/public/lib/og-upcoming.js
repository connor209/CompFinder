import { ImageResponse } from "next/og";
import { Lockup } from "@/app/Brand";
import { OG as C, OG_FACE, ogFonts } from "@/lib/og";
import { upcomingPicture } from "@/lib/upcoming";

/** What a link to a set that isn't out yet unfurls as: its name, its date, and no price. */
export async function upcomingImage(set) {
  const p = upcomingPicture(set);
  return new ImageResponse(
    (
      <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", justifyContent: "space-between", background: C.ground, color: C.ink, fontFamily: OG_FACE, fontWeight: 600, padding: "48px 64px 44px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Lockup size={40} />
          <div style={{ display: "flex", fontSize: 25 }}>lastcomp.co.uk</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <div style={{ display: "flex", fontSize: p.title.length > 18 ? 78 : 108, fontWeight: 900, letterSpacing: -3.5, lineHeight: 1 }}>{p.title}</div>
          <div style={{ display: "flex", marginTop: 26, padding: "10px 20px 13px", background: C.ink, color: C.ground, fontSize: 42, fontWeight: 900, letterSpacing: -1 }}>{p.line}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", borderTop: `4px solid ${C.ink}`, paddingTop: 20, fontSize: 28, lineHeight: 1.35 }}>
          <div style={{ display: "flex" }}>{p.features.join(", ")}</div>
          <div style={{ display: "flex", color: C.soft }}>{p.foot}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, ...(await ogFonts()) }
  );
}
