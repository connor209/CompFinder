import { gbp } from "./money.js";


/**
 * Everything the page must say out loud before the visitor trusts the number.
 *
 * The engine already works most of this out and writes it into `rec.note` —
 * an unresolved catalogue split, a bimodal price spread, comps dropped for
 * being outside the UK. The first cut of the redesign rendered none of it,
 * which is how a Charizard ex ended up showing a LOW confidence pill above a
 * sentence saying the comps "agree closely". They did not: eBay's own catalogue
 * data said the 19 sales were two different products.
 *
 * So the engine's warnings are lifted straight out of its note rather than
 * re-derived here — it knows things this layer can't see — and the page adds
 * only the caveats that come from how the PAGE searched, not how the engine
 * priced.
 */

/** The engine writes its warnings into one prose string, each led by "⚠". */
export function engineWarnings(rec) {
  const note = (rec && rec.note) || "";
  return note
    .split("⚠")
    .slice(1)
    .map((s) => s.trim().replace(/\s+/g, " "))
    .filter(Boolean);
}

/**
 * The engine's warnings are written for us ("comps", "catalog match"). A
 * visitor gets the same fact in ordinary words. Anything not recognised is
 * shown as the engine wrote it: an awkward warning beats a missing one.
 */
export function plainWarning(text) {
  if (/splits these comps into/i.test(text)) {
    const groups = [...text.matchAll(/(\d+) comp\(s\) @ £([\d,]+\.\d\d)/g)].map((m) => `${m[1]} around ${gbp(Math.round(Number(m[2].replace(/,/g, "")) * 100))}`);
    return `eBay files these sales under more than one product${groups.length ? `: ${groups.join(", ")}` : ""}. Check which version you have, because the price above mixes them.`;
  }
  const set = text.match(/^Set "(.+)" confirmed in only (\d+)\/(\d+) comps/i);
  if (set) return `${set[2]} of the ${set[3]} sales name ${set[1]}. The rest may be another printing.`;
  if (/wide price range/i.test(text)) {
    const range = text.match(/\((£[\d,]+\.\d\d)\s*-\s*(£[\d,]+\.\d\d)\)/);
    return `The sales counted run ${range ? `${range[1]} to ${range[2]}` : "a long way apart"}, so more than one version of the card may be in here.`;
  }
  return text.replace(/\s*—\s*/g, ", ");
}

/**
 * @returns {Array<{ tone: "warn"|"info", text: string }>}
 */
export function caveatsFor({ rec, derived, card }) {
  const out = [];
  const used = (rec && rec.included) || [];

  for (const w of engineWarnings(rec)) out.push({ tone: "warn", text: plainWarning(w) });

  // Sales with this card's number that were really the anniversary reprint
  // (lib/reprints.js). Said out loud, because whoever holds the reprint typed
  // the same number and this isn't their price.
  const reprints = ((rec && rec.excluded) || []).filter((c) => c.exclusionReason === "likelyReprint").map((c) => c.totalPence);
  if (reprints.length) {
    out.push({
      tone: "info",
      text: `We left out ${reprints.length} cheaper sale${reprints.length === 1 ? "" : "s"}, ${gbp(Math.max(...reprints))} or less, because that's what copies marked as an anniversary reprint sell for. If yours has an anniversary logo on it, or a different number, this isn't its price.`
    });
  }

  // How the page searched, which the engine can't know about.
  if (derived.viaName) {
    out.push({
      tone: "warn",
      text: `No sale matched collector number ${card.number}, so this is priced on the card name alone. Check you have the right number.`
    });
  }

  if (used.length === 1) {
    out.push({
      tone: "warn",
      text: "One sale is not a market. Treat this as a rough indication rather than a price."
    });
  }

  if (derived.lo != null && derived.hi != null && derived.lo > 0 && derived.hi / derived.lo >= 4 && used.length > 1
    && !engineWarnings(rec).some((w) => /wide price range/i.test(w))) {
    out.push({
      tone: "warn",
      text: `The sales counted run ${gbp(derived.lo)} to ${gbp(derived.hi)}. That is wide enough that the middle is a guide, not a going rate.`
    });
  }

  if (derived.marketUsed === 0 && used.length > 0) {
    out.push({
      tone: "info",
      text: "No UK-seller sales in the window, so this is priced from the wider market."
    });
  } else if (derived.marketUsed > 0 && !derived.ukLeads && used.length > derived.marketUsed) {
    out.push({
      tone: "info",
      text: `Only ${derived.marketUsed} of these ${used.length} sales came from UK sellers, so the price counts overseas sellers too.`
    });
  }

  if (derived.gradedTiers > 0 && used.length === 0 && !derived.subjectGrade) {
    out.push({
      tone: "info",
      text: "Every sale found was a graded slab. Those are a different market from a raw card."
    });
  }

  // The other way round, and it needs saying louder: the figure above is for a
  // SLAB. It will be several times the raw card's price, it looks exactly like
  // an ordinary answer, and nobody scrolls up to re-read their own search.
  if (derived.subjectGrade) {
    const grade = derived.subjectGrade.grade;
    out.push({
      tone: "info",
      text: grade != null
        ? `You searched for a graded card, so this is priced from sales of slabs at grade ${grade}. Raw copies are left out, and grading companies are counted together.`
        : "You searched for a graded card, so this is priced from sales of slabs. Raw copies are left out."
    });
  }

  return out;
}

export default { caveatsFor, engineWarnings };
