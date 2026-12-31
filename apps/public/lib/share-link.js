/**
 * What goes with the picture when a card is shared: a link to tap, and a line
 * saying what it sells for, whose sales those are and when we looked.
 *
 * Sold figures only, for the reason in share-card.js: this is still being read
 * in March.
 */
import CompFinderPricing from "@compfinder/core/pricing.js";
import { cardHref } from "./windows.js";
import { carryGrade, gradeAskFrom } from "./grade-ask.js";
import { shortDate } from "./share-card.js";
import { splitVariant } from "./variants.js";
import { conditionName } from "./condition-ask.js";
import { gbp } from "./money.js";

const facts = (text) => JSON.stringify(CompFinderPricing.subjectFactsFrom(text));

/**
 * The page the sender is looking at, under the card's proper spelling, so the
 * link unfurls with its picture. A grade is carried over. A reverse holo or a
 * stamped copy isn't in that spelling and changes the price, so then the
 * address stays as it was typed.
 */
export function shareLink({ site, query, q, days, condition = null }) {
  const proper = q ? carryGrade(query, q) : query;
  return site + cardHref(facts(proper) === facts(query) && splitVariant(query).key === "any" ? proper : query, days, "", condition);
}

export function shareWords({ query, card, condition = null, marketPence, used = 0, windowDays = 90, since = null, looked = null, now = new Date() }) {
  const f = CompFinderPricing.subjectFactsFrom(query);
  const grade = gradeAskFrom(query);
  const copy = [conditionName(condition)?.toLowerCase(), f.subjectReverse && !/reverse/i.test(card.name) && "reverse holo", f.subjectStamp && f.subjectStamp.kind, grade && (grade === "graded" ? "graded slab" : `${grade} slab`)].filter(Boolean).join(", ");
  const name = [card.name, card.number].filter(Boolean).join(" ") + (copy ? ` (${copy})` : "");
  if (marketPence == null || !used) return `${name} on Last Comp`;
  return `${name} usually sells for ${gbp(marketPence)}. From ${used} eBay UK sale${used === 1 ? "" : "s"} ${since ? `since ${shortDate(since)}` : `in ${windowDays} days`}, looked up ${shortDate(looked || now) || shortDate(now)}.`;
}

/**
 * What to hand the phone's share sheet, or null when it can take none of it.
 *
 * The link goes inside the words when there's a picture too. iPhones are
 * reported to pass WhatsApp the words and drop the picture, and to ignore a
 * separate `url` beside a file. This way whatever arrives either has the link
 * in it or has our address drawn on it.
 */
export function shareBundle({ file, words, link, canShare }) {
  const takes = (data) => { try { return !!canShare?.(data); } catch { return false; } };
  const tries = [
    { files: [file], text: `${words}\n${link}` },
    { files: [file], url: link },
    { text: words, url: link },
    { files: [file] }
  ];
  // Phones that can share but can't be asked can still take a plain link.
  return canShare ? tries.find(takes) || null : tries[2];
}

export default { shareLink, shareWords, shareBundle };
