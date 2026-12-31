/**
 * Cards sold twice under one number: the ordinary one, and the one with a stamp,
 * most often Pokémon Center's.
 *
 * Zarude MEP 088 (31 Dec 2026) read £7.14: about £3 for the ordinary card and £9.74
 * for the stamped one, both in one price. Cardmarket lists both with the same name
 * and number, so only the titles say which is which.
 * Set cards have it too: Skitty 64 from EX Legend Maker read £35 for a £2 card.
 *
 * Plenty of promos were ONLY ever sold at the Pokémon Center, and there "Pokémon
 * Center" in a title says nothing about the version. So it has to be seen twice
 * over: enough sales that say it and enough that don't, a good way apart.
 *
 * Pure. scripts/check-stamped.mjs pins it.
 */
const STAMPED = /pok[eé]\s*mon\s*cent(?:er|re)|pok[eé]\s*cent(?:er|re)|\bstamp(?:ed)?\b(?!\s*(?:addressed|envelope|s?ae))/i;
export const saysStamped = (title) => STAMPED.test(String(title || "")) && !/\bun-?stamped\b|\b(?:not|no|non|without)[\s-]+(?:(?:a|the)\s+)?(?:pok[eé]\s*mon\s*cent(?:er|re)|stamp)/i.test(title);

/** Sales on each side before either is a price, and how far apart they must be. */
export const EACH = 3, APART = 1.4;

const middle = (xs) => { const a = [...xs].sort((x, y) => x - y), n = a.length; return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : 0; };

/**
 * Two versions, or null. `counted` is [{ title, pence }] for the sales that are
 * plainly this card: lots, slabs and other cards already out.
 */
export function twoVersions(counted) {
  const stamped = counted.filter((c) => saysStamped(c.title)).map((c) => c.pence), rest = counted.filter((c) => !saysStamped(c.title)).map((c) => c.pence);
  if (stamped.length < EACH || rest.length < EACH) return null;
  const pence = Math.round(middle(stamped));
  return pence >= middle(rest) * APART ? { pence, used: stamped.length } : null;
}

export default { EACH, APART, saysStamped, twoVersions };
