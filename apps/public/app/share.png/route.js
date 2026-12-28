import { ImageResponse } from "next/og";
import { OG, OG_FACE, ogFonts } from "@/lib/og";
import { Lockup } from "../Brand";

/** What a link to the front page unfurls as. No price on it, so nothing to date. */
export const runtime = "nodejs";

export async function GET() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: OG.ground, color: OG.ink, fontFamily: OG_FACE }}>
        <Lockup size={54} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 84, fontWeight: 900, letterSpacing: -2.6, lineHeight: 1.04 }}>Found a card? See what it really sells for.</div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 32, fontWeight: 600, color: OG.soft }}>Pokémon card prices from real eBay UK sales. Every sale shown.</div>
        </div>
        <div style={{ display: "flex", fontSize: 32, fontWeight: 600 }}>lastcomp.co.uk</div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=86400" }, ...(await ogFonts()) }
  );
}
