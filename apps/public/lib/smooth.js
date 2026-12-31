/**
 * A smooth line through points, as an SVG path. `pts` is [[x, y]], left to right.
 *
 * It goes through every point and never past one: a curve that bulged above two
 * £10 days would draw a price nobody paid. That is what the slope limits are for
 * (monotone cubic, Fritsch and Carlson).
 */
export function smoothPath(all) {
  const pts = all.filter((p, i) => !i || p[0] > all[i - 1][0]), n = pts.length, f = (v) => v.toFixed(1);
  if (!n) return "";
  const rise = pts.slice(1).map((p, i) => (p[1] - pts[i][1]) / (p[0] - pts[i][0]));
  const slope = pts.map((_, i) => (i === 0 ? rise[0] : i === n - 1 ? rise[n - 2] : rise[i - 1] * rise[i] <= 0 ? 0 : (rise[i - 1] + rise[i]) / 2)).map((v) => v || 0);
  rise.forEach((d, i) => {
    if (d === 0) { slope[i] = slope[i + 1] = 0; return; }
    const a = slope[i] / d, b = slope[i + 1] / d, h = Math.hypot(a, b);
    if (h > 3) { slope[i] = (3 / h) * a * d; slope[i + 1] = (3 / h) * b * d; }
  });
  return pts.map(([x, y], i) => {
    if (!i) return `M${f(x)} ${f(y)}`;
    const [px, py] = pts[i - 1], t = (x - px) / 3;
    return `C${f(px + t)} ${f(py + slope[i - 1] * t)} ${f(x - t)} ${f(y - slope[i] * t)} ${f(x)} ${f(y)}`;
  }).join("");
}

/** The same line closed down to `floor`, for the wash under it. */
export const areaPath = (pts, floor) => (pts.length ? `${smoothPath(pts)}L${pts.at(-1)[0].toFixed(1)} ${floor}L${pts[0][0].toFixed(1)} ${floor}Z` : "");
