/**
 * The condition of the visitor's copy: picked from a list, never typed, and kept in
 * the address beside the sold window (windows.js).
 *
 * The four eBay has, each on its own and never two as one. It has nothing for damaged.
 */
export const CONDITION_CHOICES = [["near-mint", "Near mint"], ["lightly-played", "Lightly played"], ["moderately-played", "Moderately played"], ["heavily-played", "Heavily played"]];
/** The same four as the trade writes them. */
export const CONDITION_CODES = { NM: "near-mint", LP: "lightly-played", MP: "moderately-played", HP: "heavily-played" };
export const conditionFromParam = (value) => CONDITION_CHOICES.find(([key]) => key === value)?.[0] || null;
export const conditionName = (key) => CONDITION_CHOICES.find(([k]) => k === key)?.[1] || null;

/**
 * People still type "Gyarados 123 LP". The words come off so the card is found, and
 * do nothing else. No Pokémon card in the catalogue has any of them in its name.
 */
const WORDS = "damaged|dmg|(?:(?:lightly|light|moderately|moderate|heavily|heavy)[\\s-]+)?played|lp|mp|near[\\s-]*mint|nm";
const ALL = new RegExp(`\\b(?:${WORDS})\\b(?:\\s+condition\\b)?`, "gi");

/** "4/102 HP" and "123 HP" are heavily played. "120 HP" is the Pokémon's, as is "HP 85". */
const HP = /(^|[^\s]*\s+)hp\b(?!\s*\d)/gi;
const isStat = (before) => /^\d*0$/.test(before.trim());

/** What was typed, without the condition. Text that is nothing but a condition is left alone. */
export function stripCondition(text) {
  const s = String(text || "");
  const left = s.replace(ALL, " ").replace(HP, (m, before) => (isStat(before) ? m : before)).replace(/\s+/g, " ").trim();
  return /[a-z0-9]/i.test(left) ? left : s;
}

export default { CONDITION_CHOICES, CONDITION_CODES, conditionFromParam, conditionName, stripCondition };
