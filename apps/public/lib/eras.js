/**
 * The game's eras, newest first, cut by release date. One list for the Sets
 * menu, /sets, the sealed filter and how sealed prices are moving.
 *
 * `en` and `ja` are the day each era's first cards came out in that language.
 * Something with no release date is in no era: it is never guessed into one.
 */
export const ERAS = [
  { key: "mega-evolution", label: "Mega Evolution", en: "2025-09-26", ja: "2025-08-01" },
  { key: "scarlet-violet", label: "Scarlet & Violet", en: "2023-03-31", ja: "2023-01-20" },
  { key: "sword-shield", label: "Sword & Shield", en: "2020-02-07", ja: "2019-12-06" },
  { key: "sun-moon", label: "Sun & Moon", en: "2017-02-03", ja: "2016-12-09" },
  { key: "xy", label: "XY", en: "2013-11-08", ja: "2013-12-13" },
  { key: "black-white", label: "Black & White", en: "2011-04-25", ja: "2010-12-17" },
  { key: "heartgold-soulsilver", label: "HeartGold & SoulSilver", en: "2010-02-10", ja: "2009-10-09" },
  { key: "platinum", label: "Platinum", en: "2009-02-11", ja: "2008-10-13" },
  { key: "diamond-pearl", label: "Diamond & Pearl", en: "2007-05-01", ja: "2006-11-30" },
  { key: "ex", label: "EX", en: "2003-06-18", ja: "2003-01-31" },
  { key: "wizards", label: "Base Set to Skyridge", en: "1999-01-01", ja: "1996-01-01" }
];
const BY_KEY = new Map(ERAS.map((e) => [e.key, e]));
export const eraByKey = (key) => BY_KEY.get(key) || null;

// Promos start before their era's first set, and some kits have no date at all, but say whose they are.
const SAYS = [[/^(?:MEP)\b/, "mega-evolution"], [/^SV\b/, "scarlet-violet"], [/^SWSH\b/, "sword-shield"], [/^SM\b/, "sun-moon"], [/^XY\b/, "xy"], [/^BW\b/, "black-white"], [/^(?:HS|HGSS)\b/, "heartgold-soulsilver"], [/^DP\b/, "diamond-pearl"], [/^EX\b/, "ex"]];
// Filed under another set's date, so the date says nothing: the 2010 decks are down as 2008.
const UNDATED = /^WCD \d{4}|prize pack|trick or trade/i;

/** The era of a set or a product, or null when there is nothing to say which. */
export function eraOf({ released = null, name = null, lang = "en" } = {}) {
  if (lang === "en" && name) {
    const said = SAYS.find(([re]) => re.test(name));
    if (said) return BY_KEY.get(said[1]);
    if (UNDATED.test(name)) return null;
  }
  return released ? ERAS.find((e) => released >= e[lang === "ja" ? "ja" : "en"]) || null : null;
}

/** The dates an era runs between, `to` being the first day of the next one (null for the newest). */
export function eraSpan(key, lang = "en") {
  const i = ERAS.findIndex((e) => e.key === key), at = lang === "ja" ? "ja" : "en";
  return i < 0 ? null : { from: ERAS[i][at], to: i ? ERAS[i - 1][at] : null };
}

/** `sets` by era, newest first, with the ones we can't place last. Order inside an era is kept. */
export function byEra(sets) {
  const groups = Map.groupBy(sets, (s) => eraOf(s)?.key || null);
  return [...ERAS, { key: null, label: "Other sets" }].map((e) => ({ key: e.key, label: e.label, sets: groups.get(e.key) || [] })).filter((g) => g.sets.length);
}
