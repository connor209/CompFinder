import { ImageResponse } from "next/og";
import { SPLASH, frame } from "@/lib/splash-frame";
import { grandstander, ogFonts } from "@/lib/og";
import { Lockup } from "../Maggie";

/**
 * Frame one of the splash, as a PNG.
 *
 * iOS draws a static image on a home-screen launch before any code runs, and
 * the splash then continues from exactly that state — so this and the DOM have
 * to be the same picture. Both are generated from lib/splash-frame.js rather
 * than matched by hand, because "they looked the same when I checked" is not a
 * property that survives a padding change.
 *
 * /launch-image?w=390&h=844
 */
export const runtime = "nodejs";

const clamp = (v, lo, hi, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(Math.max(Math.round(n), lo), hi) : fallback;
};

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const width = clamp(params.get("w"), 120, 2048, 390);
  const height = clamp(params.get("h"), 120, 2732, 844);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: SPLASH.ground, fontFamily: "Grandstander" }}>
        <Lockup size={frame(width).fontSize} />
      </div>
    ),
    { width, height, ...ogFonts(await grandstander()) }
  );
}
