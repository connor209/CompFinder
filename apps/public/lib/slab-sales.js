/**
 * The graded sales a price search brings back, read rather than thrown away:
 * whose slab, what grade, and is it this card. The price leaves them all out
 * (lib/price.js); scripts/keep-slabs.mjs keeps them.
 *
 * A wrong row here is a wrong price for a grade, so a title we can't be sure of
 * gives no company or no grade, and a sale that isn't plainly this card is nobody's.
 */
import CompFinderPricing from "@compfinder/core/pricing.js";
import { marketOf, UK } from "./markets.js";
import { otherSets } from "./set-totals.js";
import { settingsForCard } from "./settings.js";
import { missedSlab } from "./slabs.js";
import { declaredSlab } from "./strays.js";
import { buildCompTokens, sameNumber } from "./tokens.js";

const COMPANIES = [
  ["PSA", /\bpsa\s?-?(?=\d|\b)/i], ["CGC", /\bcgc\s?-?(?=\d|\b)/i], ["BGS", /\bbgs\s?-?(?=\d|\b)|\bbeckett\b/i], ["SGC", /\bsgc\s?-?(?=\d|\b)/i],
  ["ACE", /\bace\s?-?(?=\d|\b)(?!\s*-?\s*(?:spec|trainer|nullifier))/i],
  ["TAG", /\btag\s*-?\s*(?:grad(?:e|ed|ing)\s*)?(?:gem\s*|mint\s*|pristine\s*)*(?=10\b|[1-9](?:\.5)?\b(?!\s*\/))/i],
  ["GetGraded", /\bget\s?graded\b/i], ["PG", /\bpg\s?-?(?=\d|\s?grad)/i], ["PCG", /\bpcg\s?-?(?=\d|\b)/i], ["AGS", /\bags\s?-?(?=\d|\b)/i],
  ["MGC", /\bmgc\s?-?(?=\d|\b)/i], ["GRAAD", /\bgraad\b/i], ["Aura", /\baura\s+grad/i], ["Ruby", /\bruby\s+grad/i], ["MVGS", /\bmvgs\b/i], ["CGA", /\bcga\s?-?(?=\d|\b)/i]
];
const LINK = "(?:[\\s:.\\-]*(?:grad(?:e|ed|es|ing)|gem|mint|mt|nm|near|pristine|perfect|black\\s+label))";
// What the older grades are called on the label: "PSA EX 5", "PSA NM-MT+ 8.5". Only straight after a company, or "Mew ex 5" is one.
const WORN = "(?:[\\s:.\\-]*(?:ex|vg|good|fair|poor|pr)\\b|\\+)";
const GRADE = "(10|[1-9](?:\\.5)?)(?![\\d.]*\\d|\\s*\\/)";
const BEFORE = new RegExp(`(?:\\b(?:psa|cgc|bgs|beckett|sgc|ace|tag|pg|pcg|ags|mgc|graad|mvgs|get\\s?graded|cga)(?:${LINK}|${WORN})*|${LINK}+)[\\s:.\\-]*${GRADE}`, "gi");
/** Old sets were printed twice, and the first run sells for several times the second. */
const FIRST = /\b(?:1\s?st|first|1\.)\s*(?:ed(?:ition|\.|n)?)\b/i;
const SPECIAL = /\bpristine\b|\bblack\s+label\b/i;
/** A raw card somebody thinks would grade well, or says isn't graded. */
const RAW = /\b(?:un|non[\s-]?|not\s+)graded\b|\braw\b|\b(?:psa|ace|cgc|bgs|grade|grading|gem\s*mint)\b[\s\d/.]*(?:or\s+\w+\s*)?\??\s*(?:ready|worthy|contender|candidate|potential|regrade|quality|\?)|\b(?:for|worth|good|ready\s+(?:for|to))\s+(?:psa|ace|cgc|bgs|grading|grade)\b|\b(?:easy|possible|potential|could\s+be)\s+(?:a\s+)?(?:psa|ace|cgc|bgs)\b/i;
/** eBay's own word for a card its seller says is NOT graded (lib/strays.js). */
const declaredRaw = (comp) => /^pre-?owned$|^used$|^ungraded$/i.test(String(comp?.condition || "").trim());

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const withoutName = (title, name) => (name ? title.replace(new RegExp(esc(String(name).trim()).replace(/['’]/g, "['’]?"), "iu"), " ") : title);

/** `{ company, grade, special, first }` for a slab, either of the first two null when it isn't said; null for a raw card. */
export function readSlab(comp, card = {}) {
  const title = String(comp?.title || ""), declared = declaredSlab(comp);
  if (!declared && (declaredRaw(comp) || RAW.test(title))) return null;
  const rest = withoutName(title, card.name);
  // Two companies named says nothing about which one's slab it is.
  const named = COMPANIES.filter(([, re]) => re.test(rest)).map(([c]) => c), company = named.length === 1 ? named[0] : null;
  const grades = new Set([...rest.replace(/\b[A-Z]{0,3}\d{1,3}\s*\/\s*[A-Z]{0,3}\d{1,3}\b/gi, " # ").matchAll(BEFORE)].map((m) => Number(m[1]))), grade = grades.size === 1 ? [...grades][0] : null;
  if (!declared && !(company && grade) && !CompFinderPricing.isGradedTitle(title) && !missedSlab(title, card)) return null;
  return { company, grade, special: SPECIAL.test(rest), first: FIRST.test(rest) };
}

/** The title with everything about the slab cut out, so the ordinary rules can say whether it is this card. */
function asRaw(title, name) {
  const own = String(name || "").trim(), rest = own ? title.replace(new RegExp(esc(own).replace(/['’]/g, "['’]?"), "iu"), " \u0001 ") : title;
  return CompFinderPricing.stripGradeMarkers(rest.replace(BEFORE, (all) => ` ${/\/\s*$/.test(all) ? all : ""} `))
    .replace(/\b(?:beckett|ace|mvgs|cga|get\s?graded|pristine|black\s+label|slab(?:bed)?|grad(?:e|ed|es|ing))\b(?!\s*-?\s*(?:spec|trainer))/gi, " ")
    .replace("\u0001", own).replace(/\s+/g, " ").trim();
}

/** Japanese said the short way, or by a set code only Japan prints: "SV2a", "sm8b". And two slabs sold together. */
const JAPAN = /\b(?:jp|jpn)\b|\bs(?:v|m)?\d{1,2}[a-z]\b/i, PAIR = /\bsequential\s+set\b/i;

/** Every graded sale among `comps` that is plainly `card`, ready to keep. `card` is priceCard()'s. */
export function slabsOf(card, comps, printing = "plain") {
  const settings = settingsForCard(card), tokens = buildCompTokens({ name: card.name, number: card.number }, card.q);
  const numbered = sameNumber(comps || [], card.number), elsewhere = new Set(otherSets(numbered, card)), out = new Map();
  const judge = (t) => CompFinderPricing.classifyExclusion(t, settings.excludeKeywords, tokens, card.number, null, settings.subjectStamp, settings.subjectReverse);
  // A card printed only in Japan doesn't mind the word; any other does.
  const english = Boolean(judge(`${card.name} ${card.number} japanese`)) && !judge(`${card.name} ${card.number}`);
  const aceSpec = numbered.some((c) => /\bace\s*-?\s*spec\b/i.test(c.title || ""));
  for (const c of numbered) {
    const item = String(c._source?.itemId ?? ""), day = String(c._source?.endedAt || "").slice(0, 10), pence = Math.round(c.itemPricePence + (c.postagePence || 0));
    if (elsewhere.has(c) || !/^\d+$/.test(item) || !/^\d{4}-\d\d-\d\d$/.test(day) || !(pence > 0)) continue;
    const slab = readSlab(c, { ...card, aceSpec });
    if (!slab) continue;
    if (PAIR.test(c.title) || (english && JAPAN.test(c.title)) || judge(asRaw(c.title, card.name))) continue;
    out.set(`${item}|${day}`, { card_id: Number(card.id), printing, item_id: item, sold_on: day, ...slab, pence, uk: marketOf(c) === UK });
  }
  return [...out.values()];
}

export default { readSlab, slabsOf };
