/**
 * The number after the slash: Base Set is 102, Base Set 2 is 130.
 *
 * The catalogue holds "4" and not "4/102", so a Base Set 2 Charizard (4/130)
 * counted towards the Base Set one: right name, right number, and "Base Set 2"
 * even has "Base Set" in it. Eight of the sixteen sales behind its price, on 28
 * December 2026. The total is printed on the card, so it settles it.
 *
 * From TCGdex's set list, read 28 December 2026. Left out on purpose: promos,
 * kits, galleries and the Celebrations sets, whose cards print something else.
 * A set that isn't here is priced as it always was, so a new one can wait.
 */
const TOTALS = {
  "151": 165, "ancient origins": 98, "aquapolis": 147, "arceus": 99,
  "ascended heroes": 217, "astral radiance": 189, "base set": 102, "base set 2": 130,
  "battle styles": 163, "black & white": 114, "black bolt": 86, "boundaries crossed": 149,
  "breakpoint": 122, "breakthrough": 162, "brilliant stars": 172, "burning shadows": 147,
  "call of legends": 95, "celestial guardians": 155, "celestial storm": 168, "champion's path": 73,
  "chaos rising": 86, "chilling reign": 198, "cosmic eclipse": 236, "crimson blaze": 69,
  "crimson invasion": 111, "crown zenith": 159, "crystal guardians": 100, "dark explorers": 108,
  "darkness ablaze": 189, "delta reign": 103, "delta species": 113, "deoxys": 107,
  "destined rivals": 182, "diamond & pearl": 130, "double crisis": 34, "dragon": 97,
  "dragon frontiers": 101, "dragon majesty": 70, "dragons exalted": 124, "eevee grove": 69,
  "emerald": 106, "emerging powers": 98, "evolutions": 108, "evolving skies": 203,
  "expedition base set": 165, "extradimensional crisis": 69, "fantastical parade": 155, "fates collide": 124,
  "firered & leafgreen": 112, "flashfire": 106, "forbidden light": 131, "fossil": 62,
  "furious fists": 111, "fusion strike": 264, "generations": 83, "genetic apex": 226,
  "great encounters": 106, "guardians rising": 145, "gym challenge": 132, "gym heroes": 132,
  "heartgold soulsilver": 123, "hidden fates": 68, "hidden legends": 101, "holon phantoms": 110,
  "journey together": 159, "jungle": 64, "kalos starter set": 39, "legend maker": 92,
  "legendary collection": 110, "legendary treasures": 113, "legends awakened": 146, "lost origin": 196,
  "lost thunder": 214, "majestic dawn": 100, "mega evolution": 132, "mega rising": 226,
  "my first battle": 48, "mysterious treasures": 123, "mythical island": 68, "neo destiny": 105,
  "neo discovery": 75, "neo genesis": 111, "neo revelation": 64, "next destinies": 99,
  "noble victories": 101, "obsidian flames": 197, "paldea evolved": 193, "paldean fates": 91,
  "paldean wonders": 93, "paradox rift": 182, "perfect order": 88, "phantasmal flames": 94,
  "phantom forces": 119, "pitch black": 84, "plasma blast": 101, "plasma freeze": 116,
  "plasma storm": 135, "platinum": 127, "pokémon go": 78, "power keepers": 108,
  "primal clash": 160, "prismatic evolutions": 131, "rebel clash": 192, "rising rivals": 111,
  "roaring skies": 108, "ruby & sapphire": 109, "sandstorm": 100, "scarlet & violet": 198,
  "secluded springs": 71, "secret wonders": 132, "shining fates": 72, "shining legends": 73,
  "shining revelry": 72, "shrouded fable": 64, "silver tempest": 195, "skyridge": 144,
  "space-time smackdown": 140, "steam siege": 114, "stellar crown": 142, "stormfront": 100,
  "sun & moon": 149, "supreme victors": 147, "surging sparks": 191, "sword & shield": 202,
  "team magma vs team aqua": 95, "team rocket": 82, "team rocket returns": 109, "team up": 181,
  "temporal forces": 162, "triumphant": 102, "triumphant light": 75, "twilight masquerade": 167,
  "ultra prism": 156, "unbroken bonds": 214, "undaunted": 90, "unified minds": 236,
  "unleashed": 95, "unseen forces": 115, "vivid voltage": 185, "white flare": 86,
  "wisdom of sea and sky": 161, "xy": 146
};

const plain = (n) => String(n || "").toLowerCase().replace(/^ex /, "").replace(/\u2019/g, "'").trim();
export const setTotal = (set) => TOTALS[plain(set)] || null;

/** Sales whose title prints our number over another set's total. None when no title prints ours: then it's likelier we're wrong. */
export function otherSets(comps, card) {
  const total = setTotal(card.set), num = String(card.number || "").split("/")[0].trim();
  if (!total || !/^\d+$/.test(num) || (card.language && card.language !== "English")) return [];
  const printed = (c) => [...String(c.title || "").matchAll(/\b(\d{1,4})\s*\/\s*(\d{2,4})\b/g)].filter((m) => Number(m[1]) === Number(num)).map((m) => Number(m[2]));
  const seen = comps.map((c) => [c, printed(c)]);
  if (!seen.some(([, p]) => p.includes(total))) return [];
  return seen.filter(([, p]) => p.length && !p.includes(total)).map(([c]) => c);
}
