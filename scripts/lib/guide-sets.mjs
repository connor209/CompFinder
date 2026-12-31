/**
 * The sets we read "pick your card" lists for and nothing else: two lookups a set
 * for a rough guide to its commons, uncommons and reverse holos (price-gauge.js).
 * The Scarlet & Violet sets are swept in full and have their own (bulk-sold.mjs).
 *
 * The whole difficulty is whose list a title is. "Evolutions" is in "Prismatic
 * Evolutions", every Sword & Shield set's lists say "Sword & Shield", and plenty
 * of lists cover several sets at once. So a list counts only when it names this set
 * and no other. Naming the era as well is fine. Naming only the era is nobody's,
 * which is why an era's own first set has to be called the base set.
 *
 * Titles are read by plainly(): lower case, no accents or apostrophes, "&" gone.
 */
import { SV_ERA } from "../../apps/public/lib/strays.js";
import { printingsOf } from "../../apps/public/lib/printings.js";

export const plainly = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/\band\b/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const ERA_NAME = { "Sword & Shield": /\bsword shield\b|\bswsh\b/, "Sun & Moon": /\bsun moon\b/, "XY": /\bxy\b/, "Black & White": /\bblack white\b/, "Mega Evolution": /\bmega evolutions?\b/, "Scarlet & Violet": /\bscarlet violet\b/,
  "Diamond & Pearl": /\bdiamond pearl\b/, "Platinum": /\bplatinum\b/, "HeartGold & SoulSilver": /\bheart ?gold soul ?silver\b|\bhgss\b/ };
/** Names that need more than looking for the words: what the title has to say, and what makes it another set's. */
const SAID = {
  "Evolutions": { yes: /\bevolutions\b/, no: /\b(?:prismatic|mega) evolutions\b/ },
  "Base Set": { yes: /\bbase set\b/, no: /\bbase set (?:2|two)\b|\bexpedition\b/ },
  "BREAKthrough": { yes: /\bbreak ?through\b/ }, "BREAKpoint": { yes: /\bbreak ?point\b/ }, "Flashfire": { yes: /\bflash ?fire\b/ },
  "30th Celebration": { yes: /\b30th (?:anniversary )?celebrations?\b/ }
};
const ASKED = { "Evolutions": "evolutions -prismatic", "Pokémon GO": "pokemon go", "Champion’s Path": "champions path" };

/** From here on these are looked up; anything older is only tried by hand (TRIED_SETS) until its lists have been judged. */
export const GUIDE_SETS = [
  "Mega Evolution", "Phantasmal Flames", "Ascended Heroes", "Perfect Order", "Chaos Rising", "Pitch Black", "Delta Reign", "30th Celebration",
  "Sword & Shield", "Rebel Clash", "Darkness Ablaze", "Champion’s Path", "Vivid Voltage", "Shining Fates", "Battle Styles", "Chilling Reign", "Evolving Skies", "Fusion Strike", "Brilliant Stars", "Astral Radiance", "Pokémon GO", "Lost Origin", "Silver Tempest", "Crown Zenith",
  "Sun & Moon", "Guardians Rising", "Burning Shadows", "Shining Legends", "Crimson Invasion", "Ultra Prism", "Forbidden Light", "Celestial Storm", "Dragon Majesty", "Lost Thunder", "Team Up", "Unbroken Bonds", "Unified Minds", "Hidden Fates", "Cosmic Eclipse",
  "XY", "Flashfire", "Furious Fists", "Phantom Forces", "Primal Clash", "Roaring Skies", "Ancient Origins", "BREAKthrough", "BREAKpoint", "Generations", "Fates Collide", "Steam Siege", "Evolutions",
  "Black & White", "Emerging Powers", "Noble Victories", "Next Destinies", "Dark Explorers", "Dragons Exalted", "Boundaries Crossed", "Plasma Storm", "Plasma Freeze", "Plasma Blast", "Legendary Treasures"
];
export const TRIED_SETS = ["Triumphant", "Stormfront", "EX Unseen Forces", "Neo Genesis", "Jungle"];
const OTHERS = ["Base Set", "Base Set 2", "Fossil", "Team Rocket", "Gym Heroes", "Gym Challenge", "Neo Discovery", "Neo Revelation", "Neo Destiny", "Celebrations", "Unleashed", "Undaunted", "Call of Legends", "Rising Rivals", "Supreme Victors",
  "Mysterious Treasures", "Secret Wonders", "Great Encounters", "Majestic Dawn", "Legends Awakened"];
const EVERY = [...new Set([...GUIDE_SETS, ...TRIED_SETS, ...SV_ERA, ...OTHERS])];

const bare = (set) => plainly(String(set).replace(/^EX /, ""));
/** Does the title name this set? An era's own first set only when the title calls it the base set. */
function names(set, t) {
  if (ERA_NAME[set]) return ERA_NAME[set].test(t) && /\bbase\b/.test(t);
  const s = SAID[set];
  if (s) return s.yes.test(t) && !s.no?.test(t) && !(set === "Base Set" && Object.values(ERA_NAME).some((e) => e.test(t)));
  return ` ${t} `.includes(` ${bare(set)} `);
}
/** Is a "pick your card" list for this set alone? */
export function listIsFor(set, title) {
  const t = plainly(title);
  return names(set, t) && !EVERY.some((o) => o !== set && names(o, t) && !` ${bare(set)} `.includes(` ${bare(o)} `));
}

/** One search a kind. A set with no reverse holos only has the ordinary one. */
export function guideSearches(set) {
  const words = ERA_NAME[set] ? `${plainly(set)} base` : ASKED[set] || bare(set), lists = "(choose,pick,select,singles)";
  const kinds = [["plain", " (common,uncommon) -reverse -ball"], ...(printingsOf(set, { number: "1", rarity: "Common" }).includes("reverse") ? [["reverse", " reverse -ball"]] : [])];
  return kinds.map(([of, rest]) => ({ kind: "list", of, cards: [], query: `${words} ${lists}${rest}` }));
}
