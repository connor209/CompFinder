/**
 * Slabs the shared rule reads as raw cards.
 *
 * Core wants the grade straight after "ACE", because "Ace" is also a One Piece
 * character and TAG TEAM is a kind of card. This site is Pokémon only, so it
 * can go further. Of 553 cards read on 28 December 2026, about 55 slabs were
 * priced as raw: "ACE Gem Mint 10", "ACE Grading Umbreon...", "Grading 9".
 */
import CompFinderPricing from "@compfinder/core/pricing.js";

// Somebody saying a raw card would grade well, or saying it isn't graded.
const RAW = /\b(?:un|non[\s-]?|not\s+)graded\b|\b(?:for|to|at|worth|good|ready)\s+(?:ace|grading)\b|\bgrading\s+(?:contender|candidate|ready|worthy|potential|condition)\b/i;
// "ACE SPEC" is a rarity and "Ace Trainer" is on the cards.
const ACE = /\bace\b(?!\s*-?\s*(?:spec|trainer))/i;
// "PG Grading 10", "Grading 9", "PCG 3". Not "Grading 10/102", which is a number.
const OTHER = /\bgrading\s+(?:gem\s+|mint\s+)*(?:10|[1-9](?:\.5)?)\b(?!\s*\/)|\b(?:pcg|ai\s?grading)\s+(?:10|[1-9](?:\.5)?)\b(?!\s*\/)/i;

/** Is this a slab core would let through as a raw copy of `card`? */
export function missedSlab(title, card) {
  const t = String(title || "");
  if (CompFinderPricing.isGradedTitle(t) || RAW.test(t)) return false;
  return (ACE.test(t) && !/\bace\b/i.test(card?.name || "")) || OTHER.test(t);
}
