/**
 * The sales behind a price on a post, so it can be checked by hand against
 * eBay. The Studio's lookup and this list both come out of pricesFrom(), so
 * the list can never explain a figure it didn't make. No fetching here.
 */
import CompFinderPricing from "@compfinder/core/pricing.js";
import { slabTiers } from "../grading.js";
import { labelFor } from "../exclusions.js";
import { marketOf } from "../markets.js";
import { priceCard } from "../price.js";
import { settingsForCard } from "../settings.js";
import { buildCompTokens } from "../tokens.js";
import { mostPaid } from "../sold-stats.js";
import { isVersion, searchOf, versionLabel, versionOf } from "./versions.js";

const TEN = "PSA 10";
export const HALF_LIFE = CompFinderPricing.DEFAULT_SETTINGS.recencyHalfLifeDays;

/** The card as it was searched. Its name on the picture can be edited; what counts as a sale of it can't. */
export function cardOf(x) {
  const at = x.number ? String(x.q || "").indexOf(` ${x.number}`) : -1;
  return { name: at > 0 ? x.q.slice(0, at) : x.name, number: x.number, set: x.set, q: x.q, ...(versionOf(x) === "plain" ? {} : { asked: searchOf(x) }) };
}
function priced(x, all) {
  const comps = all.filter((c) => isVersion(x, c.title));
  const card = cardOf(x), r = priceCard(card, comps), settings = settingsForCard(card), tokens = buildCompTokens({ name: card.name, number: card.number }, card.q);
  const tens = (list) => slabTiers(list, settings, tokens, card.number).find((g) => g.label === TEN);
  return { card, r, settings, tokens, tens };
}

/**
 * What most of these buyers paid, for a price shown as a range. On two to four
 * sales it is the lowest and the highest; on one there is no range.
 */
export function rangeOf(list) {
  const all = list.filter((p) => p > 0).sort((a, b) => a - b), most = mostPaid(all.map((p) => ({ pence: p })));
  if (most) return { saleLow: most.lo, saleHigh: most.hi };
  return all.length > 1 && all.length < 5 && all[0] < all.at(-1) ? { saleLow: all[0], saleHigh: all.at(-1) } : { saleLow: null, saleHigh: null };
}

/** What a post keeps from one lookup. */
export function pricesFrom(x, comps) {
  const { r, tens } = priced(x, comps), ten = tens(r.withSlabs);
  return { sold: r.marketPence || null, sales: r.marketUsed || null, psa10: ten?.medianPence || null, salesPsa10: ten?.count || null, ...rangeOf((r.marketRec?.included || []).map((c) => (c.itemPricePence || 0) + (c.postagePence || 0))) };
}

const EBAY = /^https:\/\/www\.ebay\.(co\.uk|com)\//;
const rowOf = (c) => ({
  pence: (c.itemPricePence || 0) + (c.postagePence || 0), item: c.itemPricePence || 0, post: c.postagePence || 0, title: String(c.title || ""),
  day: String(c._source?.endedAt || "").slice(0, 10) || null, from: marketOf(c), url: EBAY.test(c._source?.url || "") ? c._source.url : /^\d{6,}$/.test(String(c._source?.itemId || "")) ? `https://www.ebay.co.uk/itm/${c._source.itemId}` : null
});
const newest = (a, b) => String(b.day || "").localeCompare(String(a.day || "")) || b.pence - a.pence;

/**
 * { pence, used: [row], left: [row with why] }: every sale the lookup brought
 * back is in one list or the other, once. A counted UK sale has `share`, how
 * much it counts beside the newest one.
 */
export function evidenceFor(x, comps, basis) {
  const { card, r, settings, tokens, tens } = priced(x, comps);
  const kept = new Map(), why = new Map();
  if (basis === "psa10") {
    for (const c of r.withSlabs) if (tens([c])) kept.set(c._source, c);
    for (const c of comps) {
      const g = CompFinderPricing.parseGrade(c.title);
      if (g?.company !== "PSA" || g.grade !== 10) { why.set(c._source, g ? "A slab, but not a PSA 10" : "Not a PSA 10"); continue; }
      const reason = CompFinderPricing.classifyExclusion(c.title, settings.excludeKeywords, tokens, card.number, { graded: true, ...g }, settings.subjectStamp, settings.subjectReverse);
      why.set(c._source, reason ? labelFor(reason) : "Different card");
    }
  } else {
    for (const c of r.marketRec?.included || []) kept.set(c._source, c);
    for (const c of r.withSlabs) why.set(c._source, labelFor("graded"));
    // Overseas first, so a reason that says more about the sale is the one that stands.
    for (const c of r.allComps) if (marketOf(c) !== "UK") why.set(c._source, labelFor("nonUkLocation"));
    for (const c of [...(r.wide.rec?.excluded || []), ...(r.marketRec?.excluded || [])]) if (c.exclusionReason) why.set(c._source, labelFor(c.exclusionReason));
  }
  const used = [], left = [];
  for (const c of comps) {
    if (kept.has(c._source)) used.push(rowOf(c));
    else left.push({ ...rowOf(c), why: !isVersion(x, c.title) ? `Doesn’t say ${versionLabel(x)}` : why.get(c._source) || "Different card number" });
  }
  used.sort(newest); left.sort(newest);
  if (basis !== "psa10" && used[0]?.day) {
    const top = Date.parse(used[0].day);
    for (const s of used) s.share = s.day ? Math.pow(0.5, (top - Date.parse(s.day)) / 86400000 / HALF_LIFE) : null;
  }
  const p = pricesFrom(x, comps);
  return { pence: basis === "psa10" ? p.psa10 : p.sold, saleLow: p.saleLow, saleHigh: p.saleHigh, used, left };
}

export const howItIsWorkedOut = (basis) => (basis === "psa10"
  ? "The middle one of these sales, with postage. PSA 10 sales from any country count."
  : `An average of these sales, with postage, UK sellers only. Newer ones count for more: a sale ${HALF_LIFE} days older counts half as much.`);

const cell = (v) => { const s = String(v ?? ""), safe = /^[=+\-@\t]/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
const pounds = (p) => (p == null ? "" : (p / 100).toFixed(2));

/** Every sale for every card on the post, one row each. `list` is [{ name, posted, at, evidence }]. */
export function evidenceCsv(list) {
  const head = ["Card", "Price on the post", "Price from these sales", "Looked up", "Counted", "Why not", "Sold for with postage", "Item", "Postage", "Sold on", "Seller", "Counts for", "Listing title", "Link"];
  const rows = list.flatMap(({ name, posted, at, evidence: e }) => (!e ? [[name, pounds(posted), "", at || "", "", "No kept sales for this card"]]
    : [...e.used, ...e.left].map((s) => [name, pounds(posted), pounds(e.pence), e.at || at || "", s.why ? "No" : "Yes", s.why || "", pounds(s.pence), pounds(s.item), pounds(s.post), s.day || "", s.from, s.share == null ? "" : `${Math.round(s.share * 100)}%`, s.title, s.url || ""])));
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
