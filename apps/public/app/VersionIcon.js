/**
 * A tiny card for each version, so you can tell them apart without reading.
 *
 * Each draws what's different about the real thing: a standard copy has its
 * picture filled in, a reverse holo has the shine on everything but the picture,
 * a Poke Ball one has the ball, and a Master Ball one an M over it. Black only, like the rest of the site. Always
 * beside its name, so it is hidden from a screen reader. Keys are the ones in
 * lib/variants.js, and "plain" is the same as "any".
 */
const WINDOW = <rect x="4" y="4" width="12" height="9" rx="1" />;
const DRAWN = {
  any: <><rect x="4" y="4" width="12" height="9" rx="1" fill="currentColor" /><path d="M4.5 17.5h11M4.5 21.5h7" /></>,
  reverse: <>{WINDOW}<path d="M4 20.5 8 16M4.6 25 12.6 16M9.6 25 16 17.8M14.4 25 16 23.2" /></>,
  pokeball: <><path d="M4.4 14a5.6 5.6 0 0 1 11.2 0h-3.4a2.2 2.2 0 0 0-4.4 0z" fill="currentColor" /><circle cx="10" cy="14" r="5.6" /><circle cx="10" cy="14" r="2.1" /></>,
  masterball: <><path d="M6 10.5V5l4 4 4-4v5.5" strokeWidth="1.9" /><path d="M5.2 18.8a4.8 4.8 0 0 1 9.6 0z" fill="currentColor" /><circle cx="10" cy="18.8" r="4.8" /><circle cx="10" cy="18.8" r="1.5" fill="var(--bg)" /></>,
  cosmos: <path d="M7 4.5 8.1 8 11.5 9 8.1 10 7 13.5 5.9 10 2.8 9 5.9 8zM13 14l1.1 3.4 3 1.1-3 1.1L13 23l-1.1-3.4-3-1.1 3-1.1z" fill="currentColor" strokeWidth=".6" />,
  cracked: <path d="M11 1 8 9l7 4-6 5 3 9M8 9 1 12M15 13l4-3M9 18l-8 3" />,
  firsted: <><circle cx="10" cy="14" r="6.4" fill="currentColor" /><path d="m8.2 12 2.2-1.7v7.6" stroke="var(--bg)" strokeWidth="1.8" /></>,
  shadowless: <>{WINDOW}<path d="M4.5 17.5h11M4.5 21.5h7" /></>
};
export const DRAWN_KEYS = Object.keys(DRAWN);

export default function VersionIcon({ kind }) {
  return (
    <svg className="vicon" viewBox="0 0 20 28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="1" y="1" width="18" height="26" rx="2.6" />
      {DRAWN[kind === "plain" ? "any" : kind] || DRAWN.any}
    </svg>
  );
}
