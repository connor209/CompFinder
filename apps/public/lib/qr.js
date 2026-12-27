/**
 * A QR code as one SVG path, drawn here and never asked of a QR service. Same
 * as the app's lib/qr.js; the public site can't import from the business app.
 */
import qrcode from "qrcode-generator";

/** Four modules of white is what a scanner needs to find it. */
const QUIET = 4;
export function qrPath(content) {
  const qr = qrcode(0, "M");
  qr.addData(String(content));
  qr.make();
  const n = qr.getModuleCount();
  let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + QUIET} ${r + QUIET}h1v1h-1z`;
  return { size: n + QUIET * 2, d };
}
