import { gbp } from "./money.js";
import { pricedCount } from "./condition.js";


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
export function plainWarning(text, bands = null) {
  if (/splits these comps into/i.test(text)) {
    const groups = [...text.matchAll(/(\d+) comp\(s\) @ £([\d,]+\.\d\d)/g)].map((m) => `${m[1]} around ${gbp(Math.round(Number(m[2].replace(/,/g, "")) * 100))}`);
    return `eBay files these sales under more than one product${groups.length ? `: ${groups.join(", ")}` : ""}. Check which version you have, because the price above mixes them.`;
  }
  const set = text.match(/^Set "(.+)" confirmed in only (\d+)\/(\d+) comps/i);
  if (set) return `${set[2]} of the ${set[3]} sales name ${set[1]}. The rest may be another printing.`;
  if (/wide price range/i.test(text)) {
    const range = text.match(/\((£[\d,]+\.\d\d)\s*-\s*(£[\d,]+\.\d\d)\)/);
    return `The sales counted run ${range ? `${range[1]} to ${range[2]}` : "a long way apart"}, ${pricedCount(bands) > 1 ? "and condition is a big part of that. Prices by condition are below" : "so more than one version of the card may be in here"}.`;
  }
  return text.replace(/\s*—\s*/g, ", ");
}

/**
 * Whether a sale's title says it is from this promo set. Core looks for the
 * set's whole name, and nobody types "MEP Black Star Promos": all 25 Zarude
 * sales said "MEP 088" or "Black Star Promo", and the page doubted 24 of them.
 * A code like SM or XY is also an era, so it only counts joined to the number.
 */
export function namesPromo(card, title) {
  const t = String(title || ""), code = String(card.code || "").replace(/PR$/i, ""), n = String(card.number || "").match(/(\d+)\D*$/);
  if (/\bblack\s*star\b/i.test(t) && /\bpromos?\b/i.test(t)) return true;
  if (!/^[a-z]{2,5}$/i.test(code)) return false;
  if (/^(?:MEP|SVP)$/i.test(code) && new RegExp(`\\b${code}\\b`, "i").test(t)) return true;
  return !!n && new RegExp(`\\b${code}[\\s#-]*0*${Number(n[1])}\\b(?!\\s*/)`, "i").test(t);
}

/** Core's "confirmed in only" warning, counted again for a promo. Null when every sale names it. */
function promoRecount(text, card, used) {
  if (!/confirmed in only/i.test(text) || !/black star promos/i.test((card && card.set) || "")) return text;
  const n = used.filter((c) => namesPromo(card, c.title)).length;
  return n >= used.length ? null : text.replace(/only \d+\/\d+/, `only ${n}/${used.length}`);
}

/**
 * `more` goes behind the "i" beside it. The warning itself never does.
 * @returns {Array<{ tone: "warn"|"info", text: string, more?: string }>}
 */
export function caveatsFor({ rec, derived, card }) {
  const out = [];
  const used = (rec && rec.included) || [];

  for (const raw of engineWarnings(rec)) {
    const w = promoRecount(raw, card, used);
    if (w) out.push({ tone: "warn", text: plainWarning(w, derived.bands) });
  }

  // Sales with this card's number that were really the anniversary reprint
  // (lib/reprints.js). Said out loud, because whoever holds the reprint typed
  // the same number and this isn't their price.
  const reprints = ((rec && rec.excluded) || []).filter((c) => c.exclusionReason === "likelyReprint").map((c) => c.totalPence);
  if (reprints.length) {
    out.push({
      tone: "info",
      text: `If yours has an anniversary logo on it, this isn't its price.`,
      more: `We left out ${reprints.length} cheaper sale${reprints.length === 1 ? "" : "s"}, ${gbp(Math.max(...reprints))} or less, because that's what copies marked as an anniversary reprint sell for.`
    });
  }

  // Sold with a stamp and without (stamped.js): whoever holds the stamped one typed the same number.
  if (derived.stamped) {
    out.push({
      tone: "info",
      text: `If yours has a stamp on it, like Pokémon Center's, it's worth more than this: about ${gbp(derived.stamped.pence)}.`,
      more: `That's the middle of ${derived.stamped.used} sales whose sellers said theirs was stamped. We left those out of the price above.`
    });
  }

  // How the page searched, which the engine can't know about.
  if (derived.viaName) {
    out.push({
      tone: "warn",
      text: `No sale has the number ${card.number}, so this is priced on the name alone. Check yours.`
    });
  }

  if (used.length === 1) {
    out.push({
      tone: "warn",
      text: "Only one sale, so this is a rough guide."
    });
  }

  if (derived.lo != null && derived.hi != null && derived.lo > 0 && derived.hi / derived.lo >= 4 && used.length > 1
    && !engineWarnings(rec).some((w) => /wide price range/i.test(w))) {
    out.push({
      tone: "warn",
      text: `Sales ran from ${gbp(derived.lo)} to ${gbp(derived.hi)}, so this is only a guide.`
    });
  }

  if (derived.marketUsed === 0 && used.length > 0) {
    out.push({
      tone: "info",
      text: "No UK sales, so this is priced from overseas sellers."
    });
  } else if (derived.marketUsed > 0 && !derived.ukLeads && used.length > derived.marketUsed) {
    out.push({
      tone: "info",
      text: `Only ${derived.marketUsed} of these ${used.length} sales were from the UK, so overseas ones count too.`
    });
  }

  if (derived.gradedTiers > 0 && used.length === 0 && !derived.subjectGrade) {
    out.push({
      tone: "info",
      text: "Only graded slabs have sold, and those are priced differently."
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
        ? `This is the price of a slab at grade ${grade}, not a raw card.`
        : "This is the price of a graded slab, not a raw card.",
      more: "You searched for a graded card. Raw copies are left out, and grading companies are counted together."
    });
  }

  return out;
}

export default { caveatsFor, engineWarnings };
