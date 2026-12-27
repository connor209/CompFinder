/**
 * Which live listings may be shown, and which one may be the hero.
 *
 *   node scripts/check-listings.mjs      (or: npm run check)
 *
 * This guards the one number on the page that has no robustness. Everywhere
 * else a stray comp is absorbed by a median; the "buy it today for" figure is
 * a MINIMUM, so the worst match in the set is the headline — in the largest
 * type on the page, with an affiliate link under it.
 *
 * The fixture below is the real failure, from the live page on 24 Aug 2026:
 * Umbreon VMAX 215 Evolving Skies, eight sold comps, median £837.48, and a
 * hero reading "Buy it today for £44.75" pointing at a listing that was not
 * the card. Two leaks put it there — a title with no collector number sailing
 * through the sold-side guard, and cheap listings that DID carry 215/203 and
 * still weren't the card — so both a stricter number rule and a price floor
 * are needed, and this asserts each of them separately.
 */
import { plainWarning, engineWarnings } from "../apps/public/lib/caveats.js";
import { assessConfidence } from "../apps/public/lib/confidence.js";
import { readFileSync } from "node:fs";
import { safeListings, requireNumber, saysRead, LISTING_FLOOR_FRACTION } from "../apps/public/lib/listings.js";

let failures = 0;
const fail = (msg) => { console.error(`  ${msg}`); failures++; };
const eq = (label, got, want) => { if (got !== want) fail(`${label} — expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); };

const listing = (pence, title) => ({ totalPence: pence, itemPricePence: pence, title, _source: { url: `https://www.ebay.co.uk/itm/${pence}` } });

// --- the warnings beside the price, in a visitor's words --------------------
// Overseas sellers are counted too, so the count is never "N UK sales": it sat
// two lines above "UK £1,025" and disagreed with it.
eq("split across products", plainWarning("eBay's own catalog match splits these comps into 2 distinct products with no clear majority — this price blends them, which may not represent either one accurately: 17 comp(s) @ £1739.76, 13 comp(s) @ £716.84. Worth checking"),
  "eBay files these sales under more than one product: 17 around £1,739.76, 13 around £716.84. Check which version you have, because the price above mixes them.");
eq("set not named", plainWarning('Set "Evolving Skies" confirmed in only 66/69 comps used — some may be a different print, worth a quick check.'), "66 of the 69 sales name Evolving Skies. The rest may be another printing.");
eq("an unknown warning still shows", plainWarning("Something new — look"), "Something new, look");
{
  // Every warning core can write is one this file knows how to say plainly.
  const core = readFileSync(new URL("../packages/core/pricing.js", import.meta.url), "utf8");
  eq("no new kind of engine warning without words for it", (core.match(/[`"] ⚠/g) || []).length, 3);
  const prose = assessConfidence({ rec: { confidence: "Low", rawPence: 500, included: [{ totalPence: 400 }, { totalPence: 600 }] } }).prose;
  if (/UK|—|–/.test(prose)) fail(`confidence prose: ${prose}`);
  eq("no note, no warnings", engineWarnings(null).length, 0);
}

// --- 1. the Umbreon that shipped -------------------------------------------
// Titles shortened as they appeared in the print, prices exact.
const UMBREON = [
  listing(4475, "The Pokémon Company Pokémon TCG Umbreon VMAX Evolving Skies"),  // no number at all
  listing(5772, "Umbreon VMAX 215/203 Secret Rare Holo Evolving Skies"),
  listing(6164, "Pokémon TCG Umbreon VMAX Holo Full Art Evolving Skies"),
  listing(8556, "Pokémon TCG Umbreon VMAX 215/203 Evolving Skies"),
  listing(74000, "Umbreon VMAX 215/203 Alt Art Evolving Skies NM"),
  listing(81000, "Pokemon Umbreon VMAX 215/203 Evolving Skies Secret Rare")
];
const SOLD_PENCE = 80845;   // what the page showed as "sells for"
const SOLD_USED = 8;

const umbreon = safeListings({ candidates: UMBREON, number: "215", soldPence: SOLD_PENCE, soldUsed: SOLD_USED });
if (!umbreon.listings.length) {
  fail("every Umbreon listing was rejected — an empty buy module is not the fix");
} else {
  const hero = umbreon.listings[0];
  if (hero.totalPence === 4475) {
    fail("the £44.75 listing is still the hero — this is the exact bug that shipped");
  }
  if (hero.totalPence < Math.round(SOLD_PENCE * LISTING_FLOOR_FRACTION)) {
    fail(`hero at ${hero.totalPence}p is below the floor for an ${SOLD_PENCE}p card — "${hero.title}"`);
  }
  // The four cheap ones all go: one for having no number, three for being
  // impossible at 5-10% of what the card sells for.
  eq("four implausible Umbreon listings rejected", umbreon.listings.length, 2);
  if (umbreon.suppressed < 1) fail("suppressed count should tell the page something was hidden");
}

// --- 2. the number rule, on its own ----------------------------------------
// A title with NO number is dropped here, unlike the sold-side guard where it
// is deliberately kept. Positive evidence, not absence of contrary evidence.
const NUMBERED = [
  listing(10000, "Umbreon VMAX 215/203 Evolving Skies"),
  listing(11000, "Umbreon VMAX 215/203 alt art"),
  listing(900, "Pokemon Umbreon VMAX Evolving Skies card"),      // no number
  listing(800, "Umbreon VMAX 095/203 Evolving Skies")            // a different print
];
const numbered = requireNumber(NUMBERED, "215");
eq("kept only the listings that say 215", numbered.kept.length, 2);
if (numbered.kept.some((l) => /095/.test(l.title))) fail("kept a listing for a different collector number");
if (numbered.kept.some((l) => !/215/.test(l.title))) fail("kept a listing with no collector number");

// An empty buy module is worse than a cautious one: where too few carry a
// number, fall back rather than showing nothing.
const FEW = [listing(1000, "Umbreon VMAX Evolving Skies"), listing(1100, "Umbreon VMAX holo")];
eq("falls back when almost nobody writes the number", requireNumber(FEW, "215").kept.length, 2);
// A card with no number of its own can't be filtered on one.
eq("no number to match on, nothing dropped", requireNumber(FEW, null).kept.length, 2);

// --- 3. the floor only applies where it can stand --------------------------
const CHEAP_CARD = [listing(80, "Weedle 12/102 Base Set"), listing(300, "Weedle 12/102 Base Set NM")];
eq(
  "a 90p card has no floor worth applying",
  safeListings({ candidates: CHEAP_CARD, number: "12", soldPence: 200, soldUsed: 9 }).suppressed,
  0
);
// One sale is not a market to measure listings against — suppressing real
// listings against it trades a visible error for an invisible one.
const THIN = [listing(4000, "Umbreon VMAX 215/203"), listing(90000, "Umbreon VMAX 215/203 alt art")];
eq(
  "no floor on a single-comp price",
  safeListings({ candidates: THIN, number: "215", soldPence: 90000, soldUsed: 1 }).suppressed,
  0
);
eq(
  "no floor when there is no price at all",
  safeListings({ candidates: THIN, number: "215", soldPence: null, soldUsed: 0 }).suppressed,
  0
);

// If EVERY listing is under the floor, the floor is likelier wrong than every
// seller — usually a sold figure inflated by graded slabs that shouldn't have
// counted. Show them and let the caveats carry the doubt.
const ALL_LOW = [listing(1000, "Umbreon VMAX 215/203"), listing(1200, "Umbreon VMAX 215/203 NM")];
const allLow = safeListings({ candidates: ALL_LOW, number: "215", soldPence: 90000, soldUsed: 9 });
eq("all-below-floor shows the listings anyway", allLow.listings.length, 2);
eq("and reports nothing suppressed, because nothing was", allLow.suppressed, 0);

// --- 4. a genuine bargain still gets through -------------------------------
// The job is catching a 5%-of-market fake, not adjudicating a good deal.
const BARGAIN = [listing(52000, "Umbreon VMAX 215/203 Evolving Skies played"), listing(90000, "Umbreon VMAX 215/203 NM")];
const bargain = safeListings({ candidates: BARGAIN, number: "215", soldPence: 84000, soldUsed: 8 });
eq("a keen seller at 62% of market survives", bargain.listings.length, 2);
eq("cheapest-first is still the order", bargain.listings[0].totalPence, 52000);

// --- 5. an auction's price is only the bid so far --------------------------
const auction = (p, t) => ({ ...listing(p, t), _source: { auction: true, bids: 3 } });
const LIVE = [auction(31190, "Mega Gengar ex 284/217"), auction(900, "Mega Gengar ex 284/217 NM"), listing(60000, "Mega Gengar ex 284/217")];
const live = safeListings({ candidates: LIVE, number: "284", soldPence: 56205, soldUsed: 18 });
eq("a low auction isn't counted as a suspect listing", live.suppressed, 0);
eq("it is counted as an auction", live.hiddenAuctions, 1);
eq("the others are listed", live.listings.length, 2);
const HOOK = readFileSync(new URL("../apps/public/lib/use-card.js", import.meta.url), "utf8");
eq("the button never points at an auction", /cheapest: buyNow\[0\]/.test(HOOK) && /buyNow = listings\.filter\(\(l\) => !l\.auction\)/.test(HOOK), true);
for (const [title, want] of [["Mega Gengar EX SIR 284/217 *READ DESCRIPTION*", true], ["Mega Gengar ex 284/217 SIR Holo English READ DESC", true], ["Charizard 4/102 please read the description", true], ["Ready to ship Descriptive Gengar 284/217", false], ["Mew ex 151 NM", false]]) {
  eq(`"${title}" ${want ? "asks" : "doesn't ask"} to be read`, saysRead(title), want);
}

if (failures) {
  console.error(`\nlistings: ${failures} case(s) failed.`);
  process.exit(1);
}
console.log("listings: the £44.75 Umbreon hero is rejected; number rule, floor, fallbacks and bargains all hold.");
