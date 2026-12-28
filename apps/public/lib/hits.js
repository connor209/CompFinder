/**
 * Wishlist cards that have come down to what you said you'd pay.
 *
 * Only an eBay UK sold price counts. The guide price is a European average
 * with every condition in it, so a worn copy abroad would set it off.
 *
 * What you've already been told is kept on the device, so the front page says
 * it once. A card that goes back up and comes down again is news again.
 */
const TOLD = "lc-told";

export const isHit = (w, c) => !!(w?.targetPence && c?.soldPence && c.soldPence <= w.targetPence);
export const hitsOf = (list, live) => list.filter((w) => isHit(w, live.get(w.id)));
/** The price it was told at is part of it: change what you'd pay and it can tell you again. */
const mark = (w) => `${w.id}:${w.targetPence}`;
export const unseen = (hits, told) => hits.filter((w) => !told.includes(mark(w)));
/** `priced` keeps a card whose price didn't load from being forgotten, then told twice. */
export const keepTold = (told, list, live) => told.filter((m) => list.some((w) => mark(w) === m && (isHit(w, live.get(w.id)) || live.get(w.id)?.soldPence == null)));
export const marks = (hits) => hits.map(mark);

export function readTold() { try { const t = JSON.parse(localStorage.getItem(TOLD) || "[]"); return Array.isArray(t) ? t.filter((x) => typeof x === "string").slice(0, 500) : []; } catch { return []; } }
export function writeTold(t) { try { if (t.length) localStorage.setItem(TOLD, JSON.stringify([...new Set(t)])); else localStorage.removeItem(TOLD); } catch { /* told again next time */ } }
