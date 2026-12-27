import { ImageResponse } from "next/og";
import { Lockup } from "@/app/Brand";
import { OG as C, OG_FACE, ogFonts } from "@/lib/og";

const row = { display: "flex", whiteSpace: "nowrap" };

/**
 * The leaderboard picture: one set's dearest cards, or the dearest sets.
 *
 * NO CARD ART, deliberately. Five cards means five remote fetches on a route
 * unfurlers hit hard, each a chance to time out or hand back a WEBP that
 * Satori can't draw, for pictures at postage-stamp size beside the numbers.
 *
 * Every text is a flex child with nowrap: Satori lays a bare text node out
 * differently and wraps two of them into each other.
 */
export async function boardImage(fields) {
  return new ImageResponse(
    (
      <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", background: C.ground, color: C.ink, fontFamily: OG_FACE, fontWeight: 600, padding: "36px 56px 28px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Lockup size={36} />
          <div style={{ ...row, fontSize: 23 }}>{fields.domain}</div>
        </div>
        <div style={{ ...row, fontSize: 52, fontWeight: 900, letterSpacing: -1.8, lineHeight: 1, marginTop: 30 }}>{fields.name}</div>
        <div style={{ ...row, fontSize: 22, color: C.soft, marginTop: 8 }}>{fields.eyebrow}</div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between", borderTop: `4px solid ${C.ink}`, marginTop: 18 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {fields.rows.map((r) => (
              <div key={r.rank} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: `2px solid ${C.line}`, padding: "7px 0 9px" }}>
                <div style={{ display: "flex", alignItems: "baseline" }}>
                  <span style={{ ...row, width: 42, fontSize: 24, color: C.soft }}>{r.rank}</span>
                  <span style={{ ...row, fontSize: 29 }}>{r.name}</span>
                  <span style={{ ...row, fontSize: 21, color: C.soft, marginLeft: 14 }}>{r.number}</span>
                </div>
                <span style={{ ...row, fontSize: 35, fontWeight: 900, letterSpacing: -1 }}>{r.value}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 19, color: C.soft }}>
            <span style={row}>{fields.basis}</span><span style={row}>{fields.stamp}</span>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, ...(await ogFonts()) }
  );
}
