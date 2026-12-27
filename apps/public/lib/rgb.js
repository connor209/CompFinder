/**
 * 30th Celebration's three Mews are numbered R/RGB, G/RGB and B/RGB: the same
 * picture in red, green and blue. They are the only cards with no digit in the
 * number, so everything that looks for one missed it, and a £2,000 red Mew was
 * priced along with the other two and the 14c Mew from the same set.
 */
const COLOURS = { R: "red", G: "green", B: "blue" };
const NUMBER = /\b([RGB])\s*\/\s*RGB\b/i;

/** "R/RGB" out of a number or a search, or null. */
export const rgbNumber = (text) => { const m = NUMBER.exec(String(text || "")); return m ? `${m[1].toUpperCase()}/RGB` : null; };

/** Is this title the colour we want? The printed number settles it, then a colour named on its own. */
export function isColour(title, number) {
  const want = rgbNumber(number)[0], t = String(title || "");
  const printed = new Set([...t.matchAll(new RegExp(NUMBER, "gi"))].map((m) => m[1].toUpperCase()));
  const named = Object.keys(COLOURS).filter((k) => new RegExp(`\\b${COLOURS[k]}\\b`, "i").test(t));
  if (printed.size) return printed.size === 1 && printed.has(want) && named.every((k) => k === want);
  return named.length === 1 && named[0] === want && /\bRGB\b/i.test(t);
}
