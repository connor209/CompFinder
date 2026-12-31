/** Which printing a sale is of, off its title. The set sweeps and the card page read titles the same way. */
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PATTERN = /\((?:[^)]*\b(?:ball|energy|rocket|symbol|pattern)\b[^)]*)\)|\b(?:pok[eé]|love|friend|quick|dusk|great|ultra|master)\s*-?\s*ball\b|\benergy\s+(?:symbol|pattern|reverse)\b|\brocket\s+(?:symbol|pattern|reverse)\b/giu;
const REVERSE = /\brev(?:erse)?\b(?:[\s-]*(?:holo(?:foil)?|foil))?/giu, COSMOS = /\bcosmos?\b(?:\s*holo)?/giu;

/**
 * Which printing a title is of: plain, reverse, energy, cosmos, pokeball,
 * masterball, or ball for any other. A Master Ball pattern sells for many times
 * the Poke Ball one, so a title naming both is neither. The
 * card's own name goes first, or "Ultra Ball" is a ball pattern and "Prism
 * Energy" an energy one. `title` comes back without the printing's words, so the
 * pricing rules judge it as the card and not as "a different printing".
 */
export function printingOf(title, name) {
  const own = String(name || "").trim(), rest = own ? String(title).replace(new RegExp(esc(own).replace(/['’]/g, "['’]?"), "iu"), " \u0001 ") : String(title);
  const pattern = (rest.match(PATTERN) || []).join(" ");
  const kind = /ball\b/i.test(pattern) ? (/master/i.test(pattern) ? (/pok[eé]/i.test(pattern) ? "ball" : "masterball") : /pok[eé]/i.test(pattern) ? "pokeball" : "ball") : pattern ? "energy" : rest.search(COSMOS) >= 0 ? "cosmos" : rest.search(REVERSE) >= 0 ? "reverse" : "plain";
  return { kind, title: kind === "plain" ? String(title) : rest.replace(PATTERN, " ").replace(COSMOS, " ").replace(REVERSE, " ").replace("\u0001", own).replace(/\s+/g, " ").trim() };
}
