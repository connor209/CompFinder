/**
 * "Is it worth grading?", from the sales a search already returned.
 *
 * It compares two things that have happened: what a raw copy sold for, and
 * what a slab at each grade sold for, both after eBay's cut. It never says
 * how likely a grade is, because no sale tells us that, and a grade with too
 * few sales gets no figure at all rather than a guess from the grades either
 * side of it.
 *
 * Pure and server-safe: the card page, /grading and check-grading.mjs all run
 * this one file.
 */
import CompFinderPricing from "@compfinder/core/pricing.js";
import { netPence } from "./verdict.js";
import { conditionBands } from "./condition.js";
import { money } from "./market/format.js";

/** Fewest sales before a grade, or the raw card, gets a figure. The engine's own bar for pricing a slab. */
export const MIN_SALES = CompFinderPricing.DEFAULT_SETTINGS.gradedMinComps;

/**
 * The one figure we start the visitor off with: ACE's "Basic" service, £18.00
 * a card, open to anyone (Core and Value are cheaper but members only).
 * Source: https://acegrading.com/pricing, read 27 December 2026.
 *
 * Seen the same day, and not used:
 *   CGC UK Economy, £19 a card with VAT, cards worth up to £800.
 *     https://www.cgccards.uk/submit/services-fees/cgc
 *     (that page also says £17 before VAT, which doesn't add up to £19, and
 *     CGC's January 2026 notice said £18.)
 *   PSA: NOT CONFIRMED. psacard.com refused the request, so there is no PSA
 *     figure here and the page tells the visitor to put in their own.
 * Postage has no starting figure either: neither ACE's return postage nor
 * Royal Mail's insured price could be read from their own sites.
 */
export const EXAMPLE_FEE = { pence: 1800, who: "ACE", service: "Basic", asOf: "2026-12-27" };

/** Most anyone can type. A slip of the thumb shouldn't print "£9,999,999 worse off". */
export const MAX_COST_PENCE = 500000;

/**
 * Slab sales by company and grade, each judged exactly as if that slab were
 * the card being priced: a Japanese copy, a proxy or a reverse holo in a PSA
 * 10 case is not evidence about this card in one. gradedBreakdown() only
 * checks the name, so it is handed what survives.
 */
export function slabTiers(comps, settings, tokens, number) {
  const real = (comps || []).filter((c) => {
    const g = CompFinderPricing.parseGrade(c.title);
    // "Pristine 10" with no company named is a grade, not a grader.
    if (!g || g.company === "PRISTINE") return false;
    return !CompFinderPricing.classifyExclusion(c.title, settings.excludeKeywords, tokens, number,
      { graded: true, ...g }, settings.subjectStamp, settings.subjectReverse);
  });
  return CompFinderPricing.gradedBreakdown(real, settings, tokens);
}

/**
 * The two sides of the comparison, always from the same sellers. A UK raw
 * price against a slab price full of overseas sales would call the difference
 * between two countries a reason to grade. So it is UK against UK when some
 * grade has enough UK sales to answer, and everyone against everyone if not.
 */
export function gradingSides(priced, card, settings, tokens, picked = null) {
  const uk = priced.ukLeads ? slabTiers(priced.ukWithSlabs, settings, tokens, card.number) : [];
  const ukOnly = uk.some((t) => t.count >= MIN_SALES);
  const from = ukOnly ? { rec: priced.rec, pence: priced.pence, used: priced.used } : priced.wide;
  // UK sellers' own near mint price where we keep one: only ever against UK slabs.
  const bands = ukOnly && picked?.by["near-mint"] ? picked : conditionBands((from.rec && from.rec.included) || [], settings, tokens, card.number, card.set);
  return {
    tiers: ukOnly ? uk : slabTiers(priced.withSlabs, settings, tokens, card.number),
    raw: { ...rawSide({ bands, pence: from.pence, used: from.used, viaName: priced.viaName }), uk: ukOnly }
  };
}

/** The raw side: near mint where sellers said so often enough, since nobody grades a played copy. */
export function rawSide({ bands, pence, used, viaName }) {
  if (viaName) return { pence: null, count: 0, nm: false, viaName: true };
  const nm = bands?.by["near-mint"];
  return nm ? { pence: nm.pence, count: nm.used, nm: true } : { pence: pence ?? null, count: used || 0, nm: false };
}

/**
 * A worse grade that sold for more than a better one is a few odd sales, not a
 * market: on a real Umbreon VMAX seven PSA 8s, most with £100 of postage from
 * the US, came out dearer than twenty-three PSA 9s. Whichever of the pair has
 * fewer sales loses its figure (the worse grade if they tie), until the prices
 * fall the way grades do.
 */
export function inOrder(tiers) {
  const kept = [...tiers].sort((a, b) => b.grade - a.grade), odd = [];
  for (let i = 0; i + 1 < kept.length;) {
    const hi = kept[i], lo = kept[i + 1];
    if (lo.medianPence <= hi.medianPence) { i++; continue; }
    odd.push(...kept.splice(lo.count <= hi.count ? i + 1 : i, 1));
    i = 0;
  }
  return { kept, odd };
}

/**
 * A grade resting on one sale at over ten times any grade below it: one PSA 10
 * at £828.90 stood beside a £44.54 PSA 9. Measured 31 December 2026 on PSA 10s
 * against 9s: with five sales or more, 99 in 100 were under 11 times. With one,
 * nearly a third were over 10. The sale is still counted, just not priced.
 */
export const LONE_TIMES = 10;
export const loneHigh = (tier, tiers) => {
  if (tier.count !== 1) return false;
  const below = (tiers || []).filter((t) => t.grade < tier.grade && t.medianPence > 0).map((t) => t.medianPence);
  return below.length > 0 && tier.medianPence > Math.max(...below) * LONE_TIMES;
};

/** Under a tenth of the raw price either way, and the next sale could settle it differently. */
const CLOSE = 0.1;

/** What a visitor typed, in pence. Blank or nonsense is null: "not told", which is not the same as free. */
export function parseCost(text) {
  const t = String(text ?? "").replace(/[£,\s]/g, "");
  if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(t)) return null;
  const pence = Math.round(parseFloat(t) * 100);
  return pence <= MAX_COST_PENCE ? pence : null;
}

const sales = (n) => (n ? `${n} sale${n === 1 ? "" : "s"}` : "no sales");
const list = (words, last = "or") => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} ${last} ${words.at(-1)}`);
const an = (label) => (/^ACE\b/.test(label) ? "an" : "a");
const loses = (r) => (r.diff ? `${An(r.label)} ${r.label} loses you ${money(-r.diff)}` : `${An(r.label)} ${r.label} leaves you no better off`);
const An = (label) => (an(label) === "an" ? "An" : "A");

/**
 * One company's grades against selling raw.
 *
 * @returns { rows, thin, odd, headline, detail, win } where rows have a price
 * we stand behind and carry `diff` (how much better off, in pence), thin had
 * too few sales, odd sold out of order with the grades round them, and win is the lowest row you come out ahead at, or null.
 */
export function gradingAnswer({ raw, tiers, company, feePence = null, postPence = null }) {
  const none = (detail) => ({ rows: [], thin: [], odd: [], headline: "We can’t tell.", detail, win: null });
  if (raw.viaName) return none("No raw sale matched this card’s number, so there is nothing safe to compare a slab with.");
  if (raw.pence == null || raw.count < MIN_SALES) {
    return none(`Only ${sales(raw.count)} of a raw copy counted, and it takes ${MIN_SALES} before we’d compare anything with it.`.replace("Only no", "No"));
  }
  const mine = (tiers || []).filter((t) => t.company === company).sort((a, b) => b.grade - a.grade);
  const rawNet = netPence(raw.pence);
  const cost = (feePence || 0) + (postPence || 0);
  const { kept, odd } = inOrder(mine.filter((t) => t.count >= MIN_SALES));
  const rows = kept
    .map((t) => ({ key: t.key, label: t.label, grade: t.grade, count: t.count, pence: t.medianPence, diff: netPence(t.medianPence) - cost - rawNet }));
  const thin = mine.filter((t) => t.count < MIN_SALES).map((t) => ({ label: t.label, grade: t.grade, count: t.count }));
  if (!rows.length) {
    return { ...none(mine.length
      ? `It takes ${MIN_SALES} sales at a grade before we’d put a figure on it. We found ${list(mine.slice(0, 4).map((t) => `${sales(t.count)} of ${an(t.label)} ${t.label}`), "and")}.`
      : "No graded copies turned up in these sales."), thin };
  }

  const missing = (from, to) => {
    // Whole grades strictly between two rows that nothing can be said about.
    const out = [];
    for (let g = Math.ceil(from) - 1; g > to; g--) if (!rows.some((r) => r.grade === g)) out.push(`${company} ${g}`);
    return out;
  };
  const cant = (labels) => (labels.length ? ` We can’t say about ${an(labels[0])} ${list(labels)}.` : "");

  // Down from the top while each one pays.
  let at = -1;
  while (at + 1 < rows.length && rows[at + 1].diff > 0) at++;
  const above = missing(11, rows[0].grade);

  if (at < 0) {
    const top = rows[0];
    return top.grade >= 10
      ? { rows, thin, odd, win: null, headline: "Not at today’s prices.", detail: `Even ${loses(top).replace(/^An? /, (m) => m.toLowerCase())}.` }
      : { rows, thin, odd, win: null, headline: `Not with ${an(top.label)} ${top.label}.`, detail: `${loses(top)}.${cant(above)}` };
  }
  const win = rows[at], lose = rows[at + 1];
  const up = `leaves you ${money(win.diff)} better off`;
  const lower = lose ? ` ${loses(lose)}.${cant(missing(win.grade, lose.grade))}` : " We can’t say about anything lower.";
  if (win.diff < raw.pence * CLOSE) {
    const better = rows[at - 1];
    return { rows, thin, odd, win, headline: `${An(win.label)} ${win.label} only just pays.`,
      detail: `It ${up}, which is close enough to go either way.${better ? ` ${An(better.label)} ${better.label} leaves you ${money(better.diff)} better off.` : ""}${lower}` };
  }
  if (!lose) return { rows, thin, odd, win, headline: `${An(win.label)} ${win.label} pays.`, detail: `It ${up}.${lower}` };
  // "You need" is a claim about every grade below, so it isn't made over a gap.
  return missing(win.grade, lose.grade).length
    ? { rows, thin, odd, win, headline: `${An(win.label)} ${win.label} pays.`, detail: `It ${up}.${lower}` }
    : { rows, thin, odd, win, headline: `You need ${an(win.label)} ${win.label}${win.grade < 10 ? " or better" : ""}.`, detail: `It ${up}.${lower}` };
}

/** Companies with any sales here, the best-evidenced first. */
export function companiesIn(tiers) {
  const n = new Map();
  for (const t of tiers || []) {
    const c = n.get(t.company) || { company: t.company, enough: 0, all: 0 };
    c.all += t.count;
    if (t.count >= MIN_SALES) c.enough += t.count;
    n.set(t.company, c);
  }
  return [...n.values()].sort((a, b) => b.enough - a.enough || b.all - a.all || a.company.localeCompare(b.company));
}

/** What the figures have taken off so far, in words, so a blank box is never read as free. */
export function costWords({ feePence = null, postPence = null }) {
  const p = (x) => (x % 100 ? money(x) : `£${x / 100}`);
  if (feePence == null && postPence == null) return "before grading or postage, because you haven’t said what they cost";
  if (feePence == null) return `with ${p(postPence)} for postage, but before the grading itself`;
  if (postPence == null) return `with grading at ${p(feePence)}, but before any postage`;
  return `with grading at ${p(feePence)} and postage at ${p(postPence)}`;
}

/* --- the /grading list --------------------------------------------------- */

/** Fewer cards than this isn't a list worth a page: it says so, and stays out of the index. */
export const MIN_BOARD = 12;
export const BOARD_SIZE = 50;
export const BOARD_SALES = 5;

/** Raw copies this cheap get a list of their own: the money most people have to try it with. */
export const CHEAP_PENCE = 2000;

/**
 * slab_prices rows (migration 068) for one card, as the grades a comparison
 * wants. UK sellers only, like the raw price beside them. Pristine 10s and 1st
 * Editions sell for more than the plain ones, so they aren't evidence here.
 */
export const ukTiers = (rows) => (rows || []).filter((r) => !r.special && !r.first && r.uk_used >= MIN_SALES).map((r) => {
  const grade = Number(r.grade), label = `${r.company} ${grade}`;
  return { key: label, label, company: r.company, grade, count: r.uk_used, medianPence: r.uk_pence };
});

/**
 * Whether a copy too worn to be worth sending, a 6 or lower from any seller,
 * comes out ahead of the raw price in a slab. Then the raw sales are mostly
 * worse than that, and theirs isn't the price of a copy anyone would grade:
 * Lugia 14 from Secret Wonders reads £35 raw, and its PSA 6s sell for £260.
 */
export const rawTooLow = (rawPence, rows) => (rows || []).some((r) => !r.special && !r.first && Number(r.grade) <= 6 && r.used >= MIN_SALES
  && netPence(r.pence) - EXAMPLE_FEE.pence > netPence(rawPence));

/** One card for the list, at the example fee and with no postage. Null when no grade can be compared. */
export function boardRow({ raw, tiers }) {
  if (raw.count < BOARD_SALES) return null;
  const first = companiesIn(tiers).find((c) => c.enough);
  if (!first) return null;
  const a = gradingAnswer({ raw, tiers, company: first.company, feePence: EXAMPLE_FEE.pence });
  if (!a.rows.length) return null;
  // First place on a list is a bigger claim than a line on a card page, and
  // three sales once put a £38,627 slab at the top.
  const strong = a.rows.filter((r) => r.count >= BOARD_SALES);
  if (!strong.length) return null;
  const top = strong[0];
  return { rawPence: raw.pence, rawCount: raw.count, nm: raw.nm, top, next: strong[1] || null,
    // The lowest grade under a 10 that still pays: what you'd want to know before paying for a chance at one.
    low: strong.filter((r) => r.grade < 10 && r.diff > 0).at(-1) || null, ahead: top.diff > 0 };
}

/** The ways to read the list. The first is the page itself. */
export const BOARD_VIEWS = [
  { key: "gain", label: "Biggest gain", at: (r) => r.top },
  { key: "nine", label: "Pays without a 10", at: (r) => r.low },
  { key: "cheap", label: `Raw under £${CHEAP_PENCE / 100}`, at: (r) => (r.rawPence < CHEAP_PENCE ? r.top : null) }
];
export const boardView = (key) => BOARD_VIEWS.find((v) => v.key === key) || BOARD_VIEWS[0];

/** The list as the page draws it, `at` being the grade each row is about. Takes whatever the read handed back, including nothing. */
export function gradingBoard(result, view) {
  const all = result && Array.isArray(result.grading) ? result.grading : [], { at } = boardView(view);
  const ahead = all.filter((r) => r.ahead), on = ahead.map((r) => ({ ...r, at: at(r) })).filter((r) => r.at).sort((a, b) => b.at.diff - a.at.diff);
  // The oldest read behind any row on it, because that is how old the page is.
  const rows = on.slice(0, BOARD_SIZE);
  const dates = rows.map((r) => r.asOf).filter(Boolean).sort();
  return { rows, found: on.length, ready: ahead.length >= MIN_BOARD, compared: all.length, behind: all.length - ahead.length, from: dates[0] || null, to: dates.at(-1) || null };
}

/* --- what the visitor typed, on their own device ------------------------- */

const KEY = "lc-grading";
const cleanCost = (v) => (Number.isInteger(v) && v >= 0 && v <= MAX_COST_PENCE ? v : null);

export function readCosts() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    return saved && typeof saved === "object" ? { feePence: cleanCost(saved.feePence), postPence: cleanCost(saved.postPence) } : null;
  } catch { return null; }
}
export function saveCosts({ feePence, postPence }) {
  try { localStorage.setItem(KEY, JSON.stringify({ feePence: cleanCost(feePence), postPence: cleanCost(postPence) })); } catch { /* private browsing: it works, it just isn't remembered */ }
}
export function forgetCosts() { try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } }
