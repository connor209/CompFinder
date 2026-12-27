/** The words for post_items, and where an item leads. No database in here, so the browser can have it. */
import { cardPath } from "./format.js";
import { slugify } from "../slug.js";

export const SEALED_TYPES = {
  "elite-trainer-box": "Elite Trainer Boxes",
  "booster-box": "Booster boxes",
  "booster-bundle": "Booster bundles",
  booster: "Booster packs",
  blister: "Blisters",
  tin: "Tins",
  "box-set": "Boxes and collections",
  deck: "Decks",
  other: "Everything else"
};
export const LANGS = { en: "English", ja: "Japanese" };
export const CARD_TYPES = { pokemon: "Pokémon", supporter: "Supporters", trainer: "Other trainers", energy: "Energy" };

/** An English card has a page of its own with UK sales on it. Nothing else does yet. */
export const itemPath = (it) => (it.kind === "card" && it.lang === "en" && it.q ? cardPath(it.q) : `/item/${it.id}-${slugify(it.name).slice(0, 60)}`);

/** What to type into eBay to find one. */
export const itemSearch = (it) => (it.kind === "sealed" ? ["Pokemon", it.name.replace(/\s*\([^)]*\)/g, ""), it.lang === "ja" && !/japanese/i.test(it.name) && "Japanese"]
  : [it.name, it.number, it.lang === "ja" ? "Japanese" : it.set]).filter(Boolean).join(" ");
