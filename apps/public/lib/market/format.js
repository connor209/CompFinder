/** Words and figures shared by the market pages, the post images and the captions. */
export const SOURCE = "Cardmarket";

export function pctText(pct) {
  if (pct == null) return "—";
  const n = Math.round(pct * 100);
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;
}
export const tone = (pct) => (pct == null || Math.abs(pct) < 0.005 ? "flat" : pct > 0 ? "up" : "down");

/** £1,234 from £100 up, pence below it. */
export function money(pence) {
  if (pence == null) return "—";
  return pence >= 10000 ? `£${Math.round(pence / 100).toLocaleString("en-GB")}` : `£${(pence / 100).toFixed(2)}`;
}
/** 26 Dec 2026, from a plain date. Read as UTC so it can't slip a day. */
export function longDate(date) {
  const d = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
export const cardPath = (q) => `/card/${encodeURIComponent(q)}`;

export default { SOURCE, pctText, tone, money, longDate, cardPath };
