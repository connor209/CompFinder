import { ImageResponse } from "next/og";
import { Lockup } from "@/app/Maggie";
import { OG as C, grandstander, ogFonts } from "@/lib/og";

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
      <div style={{ width: 1200, height: 630, display: "flex", flexDirection: "column", background: C.ground, color: C.ink, fontFamily: "Grandstander" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "34px 56px 0" }}>
          <Lockup size={36} />
          <div style={{ ...row, fontSize: 24 }}>{fields.domain}</div>
        </div>
        <div style={{ ...row, fontSize: 50, lineHeight: 1, padding: "24px 56px 0" }}>{fields.name}</div>
        <div style={{ ...row, fontSize: 23, padding: "8px 56px 18px" }}>{fields.eyebrow}</div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between", background: C.sheet, borderRadius: "44px 44px 0 0", padding: "14px 56px 22px" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {fields.rows.map((r, i) => (
              <div key={r.rank} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", borderTop: `${i ? 2 : 0}px solid ${C.line}`, padding: "10px 0 6px" }}>
                <div style={{ display: "flex", alignItems: "baseline" }}>
                  <span style={{ ...row, width: 46, fontSize: 27, color: C.soft }}>{r.rank}</span>
                  <span style={{ ...row, fontSize: 31 }}>{r.name}</span>
                  <span style={{ ...row, fontSize: 22, color: C.soft, marginLeft: 14 }}>{r.number}</span>
                </div>
                <span style={{ ...row, fontSize: 36 }}>{r.value}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20, color: C.soft }}>
            <span style={row}>{fields.basis}</span><span style={row}>{fields.stamp}</span>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, ...ogFonts(await grandstander()) }
  );
}
