import { ImageResponse } from "next/og";
import { INK, Mark } from "./Brand";

/** Home-screen icon: the tilted card on black. iOS rounds the corners itself. */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: INK }}>
        <Mark width={172} />
      </div>
    ),
    { ...size }
  );
}
