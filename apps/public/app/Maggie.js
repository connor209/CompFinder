/**
 * Maggie the magpie, and the mark she gives the site.
 *
 * NOT a client module, on purpose: server pages, client screens and the PNG
 * routes all draw her from here, so there is one bird. Plain paths and inline
 * numbers only, because Satori (which draws the PNGs) knows no CSS classes.
 */
export const INK = "#1E1B3A";
const BEAK = "#F2A900", BEAK_DARK = "#C98500", BLUE = "#2E62C9";

/** Her head on its own: the logo, the icons and the splash. */
export function MagpieMark({ width = 42, className }) {
  return (
    <svg className={className} width={width} height={(width * 38) / 42} viewBox="0 0 42 38" aria-hidden="true">
      <path d="M14 4c9-5 21 2 22 14 1 11-8 17-17 16C10 33 6 26 7 18z" fill={INK} />
      <path d="M8 12 0 17l9 4z" fill={BEAK} />
      <path d="M13 24c5 6 14 5 18-1-1 8-7 11-12 11-4 0-6-4-6-10z" fill="#fff" />
      <circle cx="16" cy="14" r="4" fill="#fff" />
      <circle cx="15" cy="14" r="2" fill={INK} />
    </svg>
  );
}

/** Mark and name together, for the PNG routes. The site's own is Wordmark in ui.js. */
export function Lockup({ size = 34 }) {
  return (
    <div style={{ display: "flex", alignItems: "center", color: INK, fontSize: size, lineHeight: 1, whiteSpace: "nowrap" }}>
      <MagpieMark width={size * 1.55} />
      <span style={{ display: "flex", marginLeft: size * 0.36, paddingTop: size * 0.2 }}>Last Comp</span>
    </div>
  );
}

/** Sitting down, for speech bubbles and empty pages. */
export function MaggieSmall({ width = 72 }) {
  return (
    <svg className="maggie-s" width={width} height={(width * 88) / 84} viewBox="0 0 84 88" aria-hidden="true">
      <path d="M26 14C46 0 72 14 76 42c3 26-10 44-30 44C24 86 14 66 16 42z" fill={INK} />
      <path d="M18 26 0 36l18 8z" fill={BEAK} />
      <path d="M24 54c14 14 34 12 46-2-2 22-12 34-24 34-14 0-22-14-22-32z" fill="#fff" />
      <circle cx="34" cy="32" r="10" fill="#fff" />
      <circle className="maggie-eye" cx="32" cy="33" r="5" fill={INK} />
    </svg>
  );
}

/** What she says. The words are the caller's; anything with a figure in it is worked out there. */
export function MaggieSays({ children }) {
  return <div className="says"><MaggieSmall /><p>{children}</p></div>;
}

/* Made-up cards for her to stand on. Never anyone's real artwork. */
const PIC = {
  moon: (c, bg) => <><circle cx="50" cy="46" r="22" fill={c} /><circle cx="60" cy="39" r="19" fill={bg} /></>,
  flame: (c) => <><path d="M50 20c4 14 21 20 21 36a21 21 0 0 1-42 0c0-9 6-13 9-20 4 4 6 6 7 10 4-8 6-15 5-26z" fill={c} /><path d="M51 50c2 6 9 8 9 15a10 10 0 0 1-20 0c0-6 7-8 11-15z" fill="#fff" opacity=".75" /></>,
  fish: (c) => <><path d="M22 47c12-20 34-20 46-3l13-12v31L68 51c-12 17-34 16-46-4z" fill={c} /><circle cx="37" cy="43" r="4" fill="#fff" /></>,
  leaf: (c) => <><path d="M26 66c-6-30 18-46 50-44 3 32-16 54-44 46z" fill={c} /><path d="M24 74 60 38" stroke="#fff" strokeWidth="4" strokeLinecap="round" /></>
};
function Prop({ pic, frame, bg, c }) {
  return (
    <>
      <rect width="100" height="140" rx="9" fill={frame} />
      <rect x="8" y="18" width="84" height="62" rx="4" fill={bg} />
      <g transform="translate(6 3) scale(.88)">{PIC[pic](c, bg)}</g>
      <rect x="8" y="7" width="46" height="6" rx="3" fill="#fff" opacity=".85" />
      <rect x="8" y="88" width="84" height="7" rx="3.5" fill="#fff" opacity=".7" />
      <rect x="8" y="101" width="66" height="7" rx="3.5" fill="#fff" opacity=".7" />
      <rect x="8" y="124" width="26" height="6" rx="3" fill="#fff" opacity=".7" />
    </>
  );
}

/** The front page picture. */
export function MaggieBig() {
  return (
    <svg className="maggie" viewBox="0 0 560 540" role="img" aria-label="Maggie the magpie, standing on a pile of cards with one in her beak">
      <g transform="translate(150 455) rotate(-7) rotate(90) scale(1.05)"><Prop pic="leaf" frame="#3E8E4E" bg="#DDF3CF" c="#4FA85D" /></g>
      <g transform="translate(420 400) rotate(96) scale(1.15)"><Prop pic="flame" frame="#D8432B" bg="#FFD9A8" c="#EE5A24" /></g>
      <g transform="translate(300 418) rotate(84) scale(1.1)"><Prop pic="fish" frame="#2F7FD1" bg="#CDEBFF" c="#F0643C" /></g>
      <path d="M350 330C420 380 480 450 548 500c-34 12-60 4-84-10-50-32-100-76-146-116z" fill="#17486B" />
      <path d="M360 350c56 42 106 96 160 142-20 2-36-3-52-13-42-28-84-66-126-100z" fill="#2C7DA8" />
      <path d="M176 128c22-54 92-66 134-26 60 56 104 140 94 218-8 62-66 92-128 88-78-5-118-62-116-136 1-52 0-100 16-144z" fill={INK} />
      <path d="M168 238c34 30 96 34 128 78 24 34 14 74-22 92-72-4-116-54-114-128 0-14 2-28 8-42z" fill="#fff" />
      <path d="M268 206c60 8 118 70 128 170-50 4-104-24-124-72-14-34-16-68-4-98z" fill={BLUE} />
      <path d="M280 216c32 8 62 32 82 64-32 2-64-8-82-28-6-10-6-24 0-36z" fill="#fff" />
      <path d="M300 296c26 24 58 40 90 44M290 268c26 24 64 42 98 48" stroke="#1D438F" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M222 402v44m0 0-20 12m20-12 4 16m-4-16 22 8M276 406v40m0 0-20 12m20-12 4 16m-4-16 22 8" stroke={BEAK} strokeWidth="9" strokeLinecap="round" fill="none" />
      <g className="maggie-card"><g transform="translate(30 146) rotate(-14) scale(1.12)"><Prop pic="moon" frame="#2B2D5B" bg="#8FA0F0" c="#FFE27A" /></g></g>
      <path d="M180 128c-36 0-66 14-84 36 26 6 54 8 84 4z" fill={BEAK} />
      <path d="M96 164c30 0 56 2 82 0v14c-30 6-58 2-82-14z" fill={BEAK_DARK} />
      <circle cx="222" cy="132" r="21" fill="#fff" />
      <g className="maggie-eye"><circle cx="216" cy="134" r="11" fill={INK} /><circle cx="212" cy="129" r="4" fill="#fff" /></g>
      <path className="maggie-shine" d="M60 96l5 16 16 5-16 5-5 16-5-16-16-5 16-5zM160 40l4 11 11 4-11 4-4 11-4-11-11-4 11-4z" fill="#fff" />
    </svg>
  );
}

/** The top of an inside page: the title on pink, before the white sheet starts. */
export function PageHead({ title, children }) {
  return <header className="phead"><h1>{title}</h1>{children && <p>{children}</p>}</header>;
}
