/**
 * Which copy of a card somebody is holding, for "What's it worth?". Each one is
 * its own eBay search, and only sales of that copy count towards its price.
 *
 * A reverse holo and a stamp are facts the engine already reads off the words,
 * so those need no rule here. `only` is for the ones it doesn't know about.
 */
export const VERSIONS = {
  plain: { label: "Ordinary", words: "" },
  reverse: { label: "Reverse holo", words: "reverse holo" },
  prerelease: { label: "Prerelease", words: "prerelease" },
  stamped: { label: "Stamped", words: "stamped" },
  first: { label: "1st Edition", words: "1st edition", only: /\b(?:1st|first)\s*-?\s*ed(?:ition|n)?\b/i },
  shadowless: { label: "Shadowless", words: "shadowless", only: /\bshadow\s*-?\s*less\b/i },
  pokeball: { label: "Poke Ball pattern", words: "poke ball", only: /^(?!.*master\s*-?\s*ball).*\bpok[eé]\s*-?\s*ball\b/i },
  masterball: { label: "Master Ball pattern", words: "master ball", only: /^(?!.*pok[eé]\s*-?\s*ball).*\bmaster\s*-?\s*ball\b/i },
  cosmos: { label: "Cosmos holo", words: "cosmos holo", only: /\bcosmos?\b/i }
};
export const versionOf = (x) => (Object.hasOwn(VERSIONS, x?.version || "") ? x.version : "plain");
/** What to say beside the name, or nothing for an ordinary copy. */
export const versionLabel = (x) => (versionOf(x) === "plain" ? "" : VERSIONS[versionOf(x)].label);
/** The eBay search for this copy. An ordinary one is the card page's own, so it shares its answer. */
export const searchOf = (x) => [x.q, VERSIONS[versionOf(x)].words].filter(Boolean).join(" ");
/** Is this sale of the copy in hand, as far as its title says? */
export const isVersion = (x, title) => { const { only } = VERSIONS[versionOf(x)]; return !only || only.test(String(title || "")); };
