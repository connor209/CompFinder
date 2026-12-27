import { ImageResponse } from "next/og";
import { SPLASH } from "@/lib/splash-frame";
import { MagpieMark } from "./Maggie";

/** Home-screen icon: Maggie on pink, drawn from the same paths as the mark. */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: SPLASH.ground }}>
        <div style={{ display: "flex", marginRight: 10 }}><MagpieMark width={132} /></div>
      </div>
    ),
    { ...size }
  );
}
