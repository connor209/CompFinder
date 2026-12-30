/**
 * The logo and the two bits of page furniture every screen shares.
 *
 * NOT a client module, on purpose: server pages, client screens and the PNG
 * routes all draw from here, so there is one logo. Inline styles and plain
 * paths only in Mark and Lockup, because Satori (which draws the PNGs) knows
 * no CSS classes.
 */
import { Info } from "./Info";
import { INK, MARK_CARD, POUND, POUND_AT } from "@/lib/mark";

export { INK };

/** A card at an angle with a price on it: the app icon, and the back of a card we have no picture of. */
export function Mark({ width = 64, card = "#FFFFFF", ink = INK }) {
  return (
    <svg width={width} height={width} viewBox="0 0 64 64" aria-hidden="true">
      <g transform="rotate(-8 32 32)">
        <rect x={MARK_CARD[0]} y={MARK_CARD[1]} width={MARK_CARD[2]} height={MARK_CARD[3]} rx={MARK_CARD[4]} fill={card} />
        <path transform={`translate(${POUND_AT[0]} ${POUND_AT[1]}) scale(${POUND_AT[2]} -${POUND_AT[2]})`} d={POUND} fill={ink} />
      </g>
    </svg>
  );
}

/** The name, for the PNG routes. The site's own is Wordmark in ui.js: same proportions, drawn with CSS. */
export function Lockup({ size = 34, dark = false }) {
  return (
    <div style={{ display: "flex", alignItems: "center", color: dark ? "#FFFFFF" : INK, fontSize: size, fontWeight: 900, letterSpacing: size * -0.03, lineHeight: 1, whiteSpace: "nowrap" }}>
      <span style={{ display: "flex" }}>Last</span>
      <span style={{ display: "flex", marginLeft: size * 0.14, padding: `${size * 0.13}px ${size * 0.3}px ${size * 0.17}px`, background: dark ? "#FFFFFF" : INK, color: dark ? INK : "#FFFFFF" }}>Comp</span>
    </div>
  );
}

/** Something the page has to say: a wait, an empty list, an error. */
export function Note({ children }) {
  return <p className="says">{children}</p>;
}

/** The top of an inside page: a title, a line if it needs one, and the rest behind the "i". */
export function PageHead({ title, info, children }) {
  return (
    <header className="phead">
      {info ? <div className="h-i"><h1>{title}</h1><Info about="this page">{info}</Info></div> : <h1>{title}</h1>}
      {children && <p>{children}</p>}
    </header>
  );
}

/**
 * Goes ABOVE the eBay links it is about, and never behind an "i". eBay's own
 * list of wording it accepts has "Ad:" on it and "Affiliate link" on the list
 * it doesn't, and "may earn" is what the ASA calls ambiguous.
 */
export function AdNote({ style }) {
  return <p className="disclosure" style={style}><b>Ad:</b> eBay pays us commission if you buy through our eBay links.</p>;
}
