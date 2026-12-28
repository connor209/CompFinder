import { gbp } from "./money.js";
import { shortDate } from "./share-card.js";

/**
 * How much to trust the number, said in a sentence rather than a badge.
 *
 * The engine already grades a price High/Medium/Low from how many comps
 * survived. What it doesn't do is explain itself, and on this page the
 * explanation is the point: the same "Medium" means something different when
 * it comes from six tight sales than from six that ran ten to one.
 *
 * So the prose is generated from the sample rather than written: how many
 * sales, what range they covered, and — when one comp is dragging an end of
 * that range around — which one and why. A static string here would be a
 * confident-sounding sentence that stops being true on the next card.
 */
const LEVELS = { High: "high", Medium: "medium", Low: "low" };
/** The highest counted sale this many times the cheapest isn't agreement. */
const WIDE = 3;
const SEGMENTS = { High: 3, Medium: 2, Low: 1 };


/** Words a seller uses about a card that explain a price at the bottom. */
const DAMAGE = /\b(damag|crease|bent|creased|water|torn|tear|played|poor|scratch|whiten)/i;

export function assessConfidence({ rec, comps = [], windowDays = 90, since = null }) {
  const over = since ? `since ${shortDate(since)}` : `in ${windowDays} days`;
  const engine = (rec && rec.confidence) || "Low";
  const used = (rec && rec.included) || [];
  const prices = used
    .map((c) => c.totalPence ?? c.itemPricePence)
    .filter((p) => typeof p === "number" && p > 0)
    .sort((a, b) => a - b);
  // Plenty of sales a long way apart is not "High". The page said High and
  // "treat it as a ballpark" in one breath.
  const apart = prices.length > 1 && prices[prices.length - 1] / prices[0] >= WIDE;
  const tier = engine === "High" && apart ? "Medium" : engine;
  const level = LEVELS[tier] || "low";
  const filled = SEGMENTS[tier] || 1;

  if (!prices.length) {
    return { tier, level, filled, prose: `No sales in the last ${windowDays} days matched this card.` };
  }

  const lo = prices[0];
  const hi = prices[prices.length - 1];
  const n = prices.length;

  const sentences = [];
  sentences.push(
    n < 6
      ? `${n === 1 ? "One" : n} sale${n === 1 ? "" : "s"} ${over} is thin.`
      : n < 12
        ? `${n} sales ${over} is a modest sample.`
        : `${n} sales ${over}.`
  );

  if (since) sentences.push("It sells so often that those are all eBay's newest results reach.");
  if (n > 1) sentences.push(`Prices ran ${gbp(lo)} to ${gbp(hi)}`);

  // Name the comp pulling an end of the range around, when there is one. This
  // is the sentence that turns a range into an explanation.
  const cheapest = used.find((c) => (c.totalPence ?? c.itemPricePence) === lo);
  const outlier = cheapest && DAMAGE.test(cheapest.title || "") ? "the bottom one was damaged" : null;
  if (outlier && n > 1) sentences[sentences.length - 1] += ` and ${outlier}`;
  if (n > 1) sentences[sentences.length - 1] += ".";

  // Only claim agreement when the ENGINE agrees. It caps confidence at Low
  // when eBay's own catalogue data says the comps are more than one product,
  // and a page that answers that with "they agree closely, so £84.84 is a fair
  // read" is contradicting itself in the same panel — which is exactly what
  // the first cut of this did on a Charizard ex.
  const price = rec && rec.rawPence;
  if (price != null) {
    sentences.push(
      tier === "High"
        ? `They agree closely, so ${gbp(price)} is a fair read.`
        : `Treat ${gbp(price)} as a ballpark, not a fixed price.`
    );
  }

  if (n > 1 && price != null) sentences.push("Newer sales count for more than older ones.");

  return { tier, level, filled, prose: sentences.join(" ") };
}

export default { assessConfidence };
