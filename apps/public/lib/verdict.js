import { gbp } from "./money.js";

/**
 * "They're asking £40 — is that fair?"
 *
 * The tool answers "what is this worth"; standing at a table you are holding a
 * card with a price tag on it, and the question is whether to buy. That's a
 * different question and it needs three things the median alone can't give:
 *
 *   1. Position in the SOLD RANGE, not distance from the median. "12% below
 *      market" is meaningless when comps run £5 to £500 — what matters is how
 *      many real sales went for less than they're asking.
 *   2. Whether it actually SELLS. A bargain you can't shift isn't a bargain,
 *      so the liquidity read belongs in the same answer.
 *   3. What you'd NET reselling it. eBay takes its cut off the total including
 *      postage, and a £5 margin is not a £5 margin.
 */

/**
 * What eBay UK charges a business, with the VAT on it: 10.9% for Collectables
 * and 0.35% regulatory, on everything the buyer pays, plus 30p an order up to
 * £10 and 40p above. Read on 29 December 2026 at
 * ebay.co.uk/help/selling/fees-credits-invoices/fees-business-sellers?id=4809
 * which quotes them before VAT. Most card sellers can't claim that back.
 */
export const FEE_RATE = 0.135;
export const FEE_FIXED_PENCE = 48, FEE_FIXED_SMALL_PENCE = 36, SMALL_ORDER_PENCE = 1000;
export const DEFAULT_POSTAGE_PENCE = 135;

/**
 * What a business keeps of a sale, once eBay has had its cut and the card has
 * been posted. `pence` is everything the buyer paid, postage included, because
 * that is what every price on this site is. Adding the postage on again is what
 * told people a £3 card left them £2.12.
 */
export function netPence(pence, postagePence = DEFAULT_POSTAGE_PENCE) {
  return Math.round(pence * (1 - FEE_RATE) - (pence > SMALL_ORDER_PENCE ? FEE_FIXED_PENCE : FEE_FIXED_SMALL_PENCE) - postagePence);
}

/**
 * The same for somebody selling their own cards. eBay charges them nothing, but
 * the price the buyer sees has a Buyer Protection fee inside it that goes to
 * eBay: 10p, 7% of the first £20, 4% up to £300 and 2% up to £4,000, off the
 * item and not the postage. Read the same day at
 * ebay.co.uk/help/buying/paying-items/buyer-protection-fee?id=5594
 */
export function privateNetPence(pence, postagePence = DEFAULT_POSTAGE_PENCE) {
  let left = pence - postagePence - 10, kept = 0;
  if (left <= 0) return left;
  for (const [upTo, rate] of [[2000, 0.07], [28000, 0.04], [370000, 0.02]]) {
    const part = Math.min(upTo, left / (1 + rate));
    kept += part; left -= part * (1 + rate);
  }
  return Math.round(kept + Math.max(0, left));
}

/** The business fee in words, so no caption ever types it out. */
export function feeWords() {
  return `${Number((FEE_RATE * 100).toFixed(2))}% and ${FEE_FIXED_PENCE}p an order (${FEE_FIXED_SMALL_PENCE}p up to £${SMALL_ORDER_PENCE / 100})`;
}

export function assessAsk({ askPence, comps = [], marketPence, liquidity = null, postagePence = DEFAULT_POSTAGE_PENCE }) {
  if (!askPence || askPence <= 0 || marketPence == null) return null;

  const sold = comps
    .map((c) => c.totalPence)
    .filter((p) => typeof p === "number" && p > 0)
    .sort((a, b) => a - b);

  // Share of real sales that went for less than they're asking. This is the
  // honest version of "cheap" — it's a fact about completed sales rather than
  // an opinion about a central tendency.
  const below = sold.filter((p) => p < askPence).length;
  const percentile = sold.length ? below / sold.length : null;
  const vsMarket = askPence / marketPence - 1;

  const netIfResold = netPence(marketPence, postagePence);
  const marginPence = netIfResold - askPence;

  let call, tone;
  if (vsMarket <= -0.2) { call = "Well under market"; tone = "good"; }
  else if (vsMarket <= -0.05) { call = "Below market"; tone = "good"; }
  else if (vsMarket < 0.1) { call = "About right"; tone = "fair"; }
  else if (vsMarket < 0.3) { call = "Above market"; tone = "warn"; }
  else { call = "Well above market"; tone = "bad"; }

  // A keen price on something that doesn't sell is still money parked, so the
  // headline gets qualified rather than the number quietly overriding it.
  const illiquid = liquidity && (liquidity.band === "illiquid" || liquidity.band === "unknown");
  if (tone === "good" && illiquid) tone = "fair";

  const notes = [];
  if (percentile != null) {
    // `below` counts sales CHEAPER than the asking price, so zero of them means
    // every recorded sale was dearer — good for the buyer. Stating it the other
    // way round, as the first draft did, reverses the advice at exactly the two
    // prices where it matters most.
    notes.push(
      below === 0
        ? `All ${sold.length} recent sales went for more than this.`
        : below === sold.length
          ? `All ${sold.length} recent sales went for less than this.`
          : `${below} of ${sold.length} recent sales went for less than this.`
    );
  }
  if (liquidity) notes.push(liquidity.reasons[0]);
  notes.push(
    marginPence > 0
      ? `Resold at ${gbp(marketPence)} a business would net about ${gbp(Math.max(0, netIfResold))} after eBay fees and postage, roughly ${gbp(marginPence)} up.`
      : `Resold at ${gbp(marketPence)} a business would net about ${gbp(Math.max(0, netIfResold))} after eBay fees and postage, which is ${gbp(Math.abs(marginPence))} short of what they're asking.`
  );

  return { call, tone, vsMarket, percentile, below, of: sold.length, netIfResold, marginPence, notes };
}

export default { assessAsk, netPence, privateNetPence, feeWords, FEE_RATE, FEE_FIXED_PENCE, DEFAULT_POSTAGE_PENCE };
