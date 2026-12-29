/**
 * Two kinds of sale that were counted as the card and aren't it: a slab core
 * reads as a raw copy, and the same number out of a different set.
 *
 * Last Comp found both and only ever prices English and Japanese Pokemon. The
 * app prices every game, so this file is mostly about when NOT to ask: a rule
 * that can't be sure stands down, and the sale is judged as it always was.
 *
 * House pricing only (prefilterComps: /api/batch-comps, the pricing queue and
 * Quick Search). The two rules are copies of Last Comp's; what is here is the
 * app's own.
 */
import CompFinderPricing from "@compfinder/core/pricing.js";
import { FOREIGN_LANGUAGE } from "./matching.js";
import { otherSets, setTotal } from "./set-totals.js";
import { missedSlab } from "./slabs.js";

// "sv2a", "s12a", "sm10b": a code only the Asian printings carry.
const ASIAN_CODE = /\b(?:sv|s|sm|xy|bw|dp|pt)\d{1,2}[a-z]\b/i;
const ASIAN_SCRIPT = /[\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/;
const LANGUAGE = new RegExp(`\\b(?:${FOREIGN_LANGUAGE.join("|")}|jpn?|jap)\\b`, "i");

/** The set as the totals are keyed: "SWSH07: Evolving Skies" and "Black and White" are sets we know. */
const setKey = (set) => String(set || "").trim()
  .replace(/^(?:swsh|sv|sm|xy|bw|me)\d*[a-z]?\s*:\s*/i, "")
  .replace(/\s+and\s+/gi, " & ")
  .replace(/^pokemon go$/i, "Pokémon GO");

/** The set by whichever spelling the totals know, or "". "Wisdom of Sea and Sky" keeps its "and". */
const knownSet = (set) => [String(set || "").trim(), setKey(set)].find((s) => setTotal(s)) || "";

/**
 * What the two rules need to know about the card, worked out once.
 *
 * `set` comes back "" unless this is confidently an English Pokemon card with
 * a plain number from a set whose total we hold. "4/102" is left to the number
 * guards, which already drop every other total; the fault only bites on "4".
 */
export function guardFor({ name = "", number = "", set = "", setCode = "", language = "", anyLanguage = false, game = "", gameGiven = "", promo = false, text = "" } = {}) {
  const said = `${name} ${text}`;
  const known = knownSet(set);
  // A file that names another game is believed. One that names none is
  // Pokemon only if the set or the words say so.
  const pokemon = game === "pokemon" || (!game && !gameGiven && (Boolean(known) || /\bpok[eé]mon\b/i.test(`${said} ${set}`)));
  const english = (!language || /^english$/i.test(language)) && !LANGUAGE.test(said) && !ASIAN_SCRIPT.test(said) && !ASIAN_CODE.test(`${setCode} ${said}`);
  const plainNumber = /^\d{1,3}$/.test(String(number || "").trim());
  return {
    pokemon,
    english,
    name,
    set: pokemon && english && !anyLanguage && !promo && plainNumber ? known : "",
    number: String(number || "").trim(),
    // Our own copy may be a slab core can't read either. Then its slab sales are its sales.
    slab: missedSlab(said, { name: "" }),
    ace: /\bace\b/i.test(said)
  };
}

// "PSA/ACE ready", "possible ACE 10", "raw": a seller talking a raw card up.
// "ACE Rare" is how the ACE SPEC rarity gets written, and "Ace Cards" is a shop.
const TALKED_UP = /\braw\b|\b(?:worthy|contender|candidate|potential(?:ly)?|possibl[ey]|quality|material)\b|\bready\b(?!\s+to\s+(?:post|ship|send))|\bace\s+(?:rare|cards?|collect\w*|condition)\b/i;
const ACE_SPEC = /\bace\s*-?\s*spec\b/i;

/** The bare word ACE taken out, so only a grader and a grade can make it a slab. */
const withoutAce = (t) => t.replace(/\bace\b/gi, " ");

/**
 * Is this sale a slab the engine would count as a raw copy of our card?
 * `aceSpec` is whether the sales themselves call this card an ACE SPEC, since
 * sellers shorten that rarity to plain "ACE".
 */
export function isUnreadSlab(title, guard, { aceSpec = false } = {}) {
  let t = String(title || "");
  if (!guard?.pokemon || TALKED_UP.test(t)) return false;
  if (guard.ace || aceSpec) t = withoutAce(t);
  // PCG is a Japanese era ("PCG 9") as well as a small grading company.
  if (!guard.english) t = t.replace(/\bpcg\b/gi, " ");
  return missedSlab(t, { name: guard.name });
}

/**
 * eBay makes a card's seller say Graded or Ungraded, and Graded reaches us as
 * the condition "New (other)". Of 30,820 such sales the app had seen by 29
 * December 2026, 94% said so in the title and none said raw. It is eBay's own
 * field, so unlike the wording above it is believed for every game.
 */
export const isDeclaredSlab = (c) => /^new \(other\)$/i.test(String(c?.condition || "").trim()) && !/\b(?:un|non[\s-]?|not\s+)graded\b/i.test(c?.title || "");

// "10/10" is praise, "4/12" is a date and "4/1999" is a year. No set here has
// a total under 34 or over 264.
const NOT_A_TOTAL = /\b\d{1,4}\s*\/\s*(?:[0-2]?\d|\d{4}|[3-9]\d\d)\b/g;

/** Every sale one of the two rules leaves out, with why. The rest aren't in the map. */
export function guardSales(plan, comps) {
  const out = new Map();
  const list = comps || [];
  const guard = plan?.guard;
  // `slab` is read off grading words, and outside Pokemon "Ace" is a One Piece character.
  const ours = plan?.settings?.subjectGrade || (guard?.pokemon && guard.slab);
  if (!ours) for (const c of list) if (isDeclaredSlab(c)) out.set(c, { exclusionReason: "graded", exclusionDetail: "eBay's condition says graded" });
  if (!guard?.pokemon) return out;
  if (!ours) {
    const name = String(guard.name || "").toLowerCase();
    const aceSpec = list.some((c) => ACE_SPEC.test(c.title || "") && String(c.title).toLowerCase().includes(name));
    for (const c of list) if (!out.has(c) && isUnreadSlab(c.title, guard, { aceSpec })) out.set(c, { exclusionReason: "graded", exclusionDetail: "names a grading company" });
  }
  if (guard.set) {
    const read = new Map(list.map((c) => [{ title: String(c.title || "").replace(NOT_A_TOTAL, " ") }, c]));
    for (const r of otherSets([...read.keys()], { set: guard.set, number: guard.number, language: "English" })) {
      const c = read.get(r);
      if (!out.has(c)) out.set(c, { exclusionReason: "otherSet", exclusionDetail: `ours is ${Number(guard.number)}/${setTotal(guard.set)}` });
    }
  }
  return out;
}
