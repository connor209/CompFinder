/**
 * The condition a visitor typed beside a card: "Gyarados 123 LP", "near mint
 * Charizard 4/102". Like a grade it is about their copy and not about which card
 * it is, so it comes off before the card is looked for and rides along in the
 * address (grade-ask.js).
 *
 * Three answers and no more, because sellers' titles don't support a finer one
 * (condition.js). No Pokémon card in the catalogue has any of these words in its name.
 */
const WORDS = {
  damaged: "damaged|dmg",
  played: "(?:(?:lightly|light|moderately|moderate|heavily|heavy)[\\s-]+)?played|lp|mp",
  "near mint": "near[\\s-]*mint|nm"
};
const reader = (w, flags) => new RegExp(`\\b(?:${w})\\b(?:\\s+condition\\b)?`, flags);
const READ = Object.entries(WORDS).map(([kind, w]) => [kind, reader(w, "i")]);
const ALL = reader(Object.values(WORDS).join("|"), "gi");

/** "4/102 HP" and "123 HP" are heavily played. "120 HP" is the Pokémon's, as is "HP 85". */
const HP = /(^|[^\s]*\s+)hp\b(?!\s*\d)/gi;
const isStat = (before) => /^\d*0$/.test(before.trim());
const hasHp = (text) => [...text.matchAll(HP)].some((m) => !isStat(m[1]));

/** "near mint", "played", "damaged", or null. The worst one named, so "NM/LP" is played. */
export function conditionAskFrom(text) {
  const s = String(text || "");
  const found = READ.find(([, re]) => re.test(s))?.[0] || null;
  return found !== "damaged" && hasHp(s) ? "played" : found;
}

/** The same words without the condition. Text that is nothing but a condition is left alone. */
export function stripCondition(text) {
  const s = String(text || "");
  const left = s.replace(ALL, " ").replace(HP, (m, before) => (isStat(before) ? m : before)).replace(/\s+/g, " ").trim();
  return /[a-z0-9]/i.test(left) ? left : s;
}

export default { conditionAskFrom, stripCondition };
