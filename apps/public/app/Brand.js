/**
 * The logo and the two bits of page furniture every screen shares.
 *
 * NOT a client module, on purpose: server pages, client screens and the PNG
 * routes all draw from here, so there is one logo. Inline styles and plain
 * paths only in Mark and Lockup, because Satori (which draws the PNGs) knows
 * no CSS classes.
 */
export const INK = "#14161A";

// The pound sign from the typeface, as a path, so the icon needs no font.
const POUND = "M53 0V315Q105 321 156 340Q207 358 249 388Q291 417 316 456Q341 496 341 545Q341 573 332 603Q323 633 303 666L243 765Q197 841 176 912Q154 983 154 1048Q154 1171 225 1264Q296 1358 422 1410Q549 1463 717 1463Q953 1463 1100 1346Q1246 1229 1282 1037L875 931Q871 1045 834 1098Q797 1150 720 1150Q647 1150 612 1108Q578 1065 578 999Q578 946 598 882Q619 819 657 754L691 697Q711 665 720 629Q729 593 729 557Q729 481 691 412Q653 344 583 309L482 259L453 316H1269V0ZM54 653V763H1078V653Z";

/** A card at an angle with a price on it: the app icon, and the back of a card we have no picture of. */
export function Mark({ width = 64, card = "#FFFFFF", ink = INK }) {
  return (
    <svg width={width} height={width} viewBox="0 0 64 64" aria-hidden="true">
      <g transform="rotate(-8 32 32)">
        <rect x="16" y="9.5" width="32" height="45" rx="3.4" fill={card} />
        <path transform="translate(23.4 41) scale(.0129 -.0129)" d={POUND} fill={ink} />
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

/** The top of an inside page. */
export function PageHead({ title, children }) {
  return <header className="phead"><h1>{title}</h1>{children && <p>{children}</p>}</header>;
}
