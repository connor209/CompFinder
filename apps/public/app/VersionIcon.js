/**
 * A round symbol for each version of a card. On a set page they stand alone under
 * each card, with a legend at the top saying which is which, so each has to be
 * known at a glance: the balls are in their own colours, and a reverse holo has
 * bands of foil. The one place the site uses colour that isn't a card or a move.
 *
 * Flat, and no ids, because hundreds are on one page. Hidden from a screen reader:
 * the link or the legend says the name. Keys are the ones in lib/variants.js, and
 * "plain" is the same as "any".
 */
const INK = "#14161A";
const ring = (fill = "none") => <circle cx="12" cy="12" r="10.6" fill={fill} stroke={INK} strokeWidth="1.8" />;
const TOP = "M1.4 12a10.6 10.6 0 0 1 21.2 0z", BAND = <><path d="M1.4 12h21.2" stroke={INK} strokeWidth="2" /><circle cx="12" cy="12" r="3.4" fill="#fff" stroke={INK} strokeWidth="1.9" /></>;
const DRAWN = {
  any: <circle cx="12" cy="12" r="11.5" fill={INK} />,
  reverse: <>{ring("#BFE6F7")}<path d="M12 1.4A10.6 10.6 0 0 0 1.4 12L12 1.4z" fill="#F9C9DE" /><path d="M1.4 12 12 1.4A10.6 10.6 0 0 1 17.6 3L3 17.6A10.6 10.6 0 0 1 1.4 12z" fill="#FBE49A" /><path d="M21 6.4 6.4 21A10.6 10.6 0 0 0 12 22.6L22.6 12A10.6 10.6 0 0 0 21 6.4z" fill="#CDBDF2" />{ring()}</>,
  pokeball: <>{ring("#fff")}<path d={TOP} fill="#E3352F" />{BAND}{ring()}</>,
  masterball: <>{ring("#fff")}<path d={TOP} fill="#6B3FA0" /><path d="M2.6 7.6a4 4 0 0 1 4.3 3.9H1.4c.1-1.4.5-2.7 1.2-3.9zM21.4 7.6a4 4 0 0 0-4.3 3.9h5.5a10.6 10.6 0 0 0-1.2-3.9z" fill="#EE6FA8" /><path d="M9.2 7.6V3.9l2.8 2.6 2.8-2.6v3.7" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />{BAND}{ring()}</>,
  cosmos: <>{ring("#27336B")}<path d="M9 4.5l1.5 4L14.5 10l-4 1.5L9 15.5 7.5 11.5 3.5 10l4-1.5zM16.5 13l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z" fill="#fff" /></>,
  cracked: <>{ring("#D3EEFA")}<path d="M13 1.5 10 9l7 3.5-5 3.5 1.5 6.5M10 9 1.8 11M17 12.5l5.3-2.5M12 16l-7 4" fill="none" stroke={INK} strokeWidth="1.3" strokeLinejoin="round" /></>,
  firsted: <>{ring("#fff")}<path d="M9 8.6 12.8 6v12" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" /></>,
  shadowless: ring("#fff")
};

export default function VersionIcon({ kind }) {
  return <svg className="vicon" viewBox="0 0 24 24" aria-hidden="true">{DRAWN[kind === "plain" ? "any" : kind] || DRAWN.any}</svg>;
}
