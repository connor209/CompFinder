import { pctText, tone } from "@/lib/market/format";

/** A move, up or down. Never colour on its own: the arrow says which way. */
export function Pct({ value, plain }) {
  const t = plain ? "flat" : tone(value);
  return (
    <span className="pct" data-tone={t}>
      {t !== "flat" && <svg viewBox="0 0 10 10" aria-hidden="true"><path d={t === "down" ? "M5 9 1 2h8z" : "M5 1l4 7H1z"} /></svg>}
      {pctText(value)}
    </span>
  );
}
