/**
 * The page's pricing pipeline, in one place.
 *
 * Lives here rather than in scripts/ because it IS the page's behaviour; the
 * harnesses import it from the app, not the other way round. Extracted after
 * the Pulse comparisons were found to have drifted away from it. compare-pulse.mjs was
 * still scoring with DEFAULT_SETTINGS, no collector-number guards, and
 * finalPence — the recommended LISTING price, floored at £2.49 and rounded up
 * a charm ladder — against a best-sellers list where a third of the cards are
 * worth under £5. It was measuring a floor, not a market, and it would have
 * gone on measuring one through a re-run meant to check our accuracy.
 *
 * Every harness that prices a card should call this, so there is one answer to
 * "what does the page actually do" rather than four copies drifting apart.
 */
import CompFinderPricing from "@compfinder/core/pricing.js";
import { buildCompTokens, sameNumber } from "./tokens.js";
import { UK, splitByMarket } from "./markets.js";
import { isPromoCard, settingsForCard } from "./settings.js";
import { saysStamped, twoVersions } from "./promo-versions.js";
import { knownCut, reprintCut } from "./reprints.js";
import { otherSets } from "./set-totals.js";
import { missedSlab } from "./slabs.js";
import { declaredSlab, strays } from "./strays.js";
import { preorders } from "./upcoming.js";

/**
 * How many sales by UK sellers it takes for the price to be theirs alone.
 *
 * Two thirds of what sells on eBay UK comes from overseas sellers, and a card
 * can go for a third more there with the postage on. Someone here pricing a
 * card wants what it sells for here, so five UK sales make the price. Under
 * five it is one or two buyers' luck, and the pooled figure is the safer one.
 * Five is also where the page starts saying what most people paid.
 */
export const MIN_UK_SALES = 5;

const totalOf = (c) => c.itemPricePence + (c.postagePence || 0);

/**
 * `card` is { name, number, set, q } — q being the text the search was run
 * with. `comps` is the raw array from /api/price.
 *
 * Returns the headline (`pence`, and the `rec` it came from): UK sellers alone
 * where there are MIN_UK_SALES of them, everyone otherwise. `ukLeads` says
 * which, and `wide` is always the pooled one, so a page can show both.
 */
export function priceCard(card, comps = [], { market = UK } = {}) {
  const settings = settingsForCard(card);
  const tokens = buildCompTokens({ name: card.name, number: card.number }, card.q);
  const numbered = sameNumber(comps, card.number), elsewhere = new Set(otherSets(numbered, card));
  const aceSpec = numbered.some((c) => /\bace\s*-?\s*spec\b/i.test(c.title || ""));
  const slabs = new Set(settings.subjectGrade ? [] : numbered.filter((c) => declaredSlab(c) || missedSlab(c.title, { ...card, aceSpec })));
  const early = new Set(preorders(numbered, card.set));
  const ours = numbered.filter((c) => !elsewhere.has(c) && !slabs.has(c) && !early.has(c));
  const plain = (list) => CompFinderPricing.recommend(list, settings, tokens, "sold", card.number, card.set);
  // The other version of a promo printed twice (promo-versions.js). UK sales settle
  // it where they can: postage alone puts an overseas copy well above one from here.
  const versions = isPromoCard(card) && !settings.subjectGrade && !settings.subjectStamp ? [splitByMarket(ours, market).chosen, ours].reduce((found, l) => found || (l.length ? twoVersions(plain(l).included.map((c) => ({ title: c.title, pence: totalOf(c) }))) : null), null) : null;
  const askedStamped = saysStamped(card.asked || card.q), wrongVersion = (c) => !!versions && saysStamped(c.title) !== askedStamped;
  const guarded = ours.filter((c) => !wrongVersion(c));
  const { chosen, rest } = splitByMarket(guarded, market);
  // Out of a raw price, but they are what a graded one is made of.
  const withSlabs = numbered.filter((c) => !elsewhere.has(c) && !early.has(c) && !wrongVersion(c));
  const all = [...chosen, ...rest];

  // Each side is judged by itself: pooled, eBay's product ids can throw out
  // good UK sales, and the gap has to be read with those in it. The answer is
  // then used on every list, so the figures agree about which are the reprint.
  const sides = [chosen, rest].map((l) => (l.length ? plain(l) : { included: [], excluded: [] }));
  const tagged = sides.map((r) => r.excluded.filter((c) => c.exclusionReason === "reprint").map(totalOf)), everyTag = tagged.flat();
  // A card we know was reprinted has a line for each side; any other needs the gap.
  const gap = reprintCut(everyTag, sides.flatMap((r) => r.included).map(totalOf));
  const [cutHere, cutAbroad] = tagged.map((t) => knownCut(card, t, everyTag) ?? gap);
  const here = new Set(chosen.map((c) => c._source));
  const uncopied = cutHere == null ? plain : (list) => {
    const isLow = (c) => totalOf(c) <= (here.has(c._source) ? cutHere : cutAbroad), low = list.filter(isLow), first = plain(list);
    if (!first.included.some(isLow)) return first;
    // All of them go before the second look, not just the ones that had counted:
    // with fewer sales some rules stand down, and the rest would come back in.
    const why = new Map(first.excluded.map((c) => [c._source, c.exclusionReason]));
    const r = plain(list.filter((c) => !isLow(c)));
    const left = low.map((c) => ({ ...c, totalPence: totalOf(c), exclusionReason: /^priceOutlier|^$/.test(why.get(c._source) || "") ? "likelyReprint" : why.get(c._source) }));
    return { ...r, excluded: [...r.excluded, ...left] };
  };
  // Last, once everything that isn't the card has gone: what is far off the rest.
  const price = (list) => {
    const r = uncopied(list), coreCut = (why) => r.excluded.filter((c) => c.exclusionReason === why).length;
    const odd = strays(r.included.map(totalOf), card.set, { high: coreCut("priceOutlier"), low: coreCut("priceOutlierLow") });
    if (!odd.high.size && !odd.low.size) return r;
    const why = new Map(r.included.map((c, i) => [c._source, odd.high.has(i) ? "priceOutlier" : odd.low.has(i) ? "priceOutlierLow" : null]).filter(([, w]) => w));
    // Only the sales that counted go round again: with fewer of them, some of the
    // rules stand down, and a £451 sealed pack already refused would come back.
    const counted = new Set(r.included.map((c) => c._source));
    const again = plain(list.filter((c) => counted.has(c._source) && !why.has(c._source)));
    return { ...again, strayed: why.size, excluded: [...r.excluded, ...again.excluded, ...list.filter((c) => why.has(c._source)).map((c) => ({ ...c, totalPence: totalOf(c), exclusionReason: why.get(c._source) }))] };
  };
  let rec = all.length ? price(all) : null;

  // NUMBER FALLBACK. If requiring the collector number rejects every comp but
  // the name alone matches several, the number is likelier wrong than the
  // market empty. Mirrors the card screen.
  let viaName = false;
  // Not when what went was the reprint: the name alone would bring it all back.
  if (rec && (rec.included || []).length === 0 && !rec.excluded.some((c) => c.exclusionReason === "likelyReprint")) {
    const alt = CompFinderPricing.recommend(
      all, settings, buildCompTokens({ name: card.name }, card.q), "sold", null, card.set
    );
    if ((alt.included || []).length >= 3) { rec = alt; viaName = true; }
  }

  const marketRec = chosen.length ? price(chosen) : null;

  const used = rec ? rec.included || [] : [];
  const marketUsed = marketRec ? (marketRec.included || []).length : 0;
  // A stray taken out still sold here: it mustn't hand the price to overseas sellers.
  const ukLeads = marketRec?.rawPence != null && marketUsed + (marketRec.strayed || 0) >= MIN_UK_SALES;
  const wide = { rec, pence: rec?.rawPence ?? null, used: used.length };

  // Every sale that isn't in the headline, each with the reason. When UK
  // sellers lead, a good sale from abroad is left out for being from abroad
  // and nothing else, and it has to be counted or the workings don't add up.
  let excludedComps = rec ? rec.excluded || [] : [];
  if (ukLeads) {
    const abroad = rest.length ? price(rest) : null;
    excludedComps = [
      ...(marketRec.excluded || []),
      ...((abroad && abroad.excluded) || []),
      ...((abroad && abroad.included) || []).map((c) => ({ ...c, exclusionReason: "nonUkLocation" }))
    ];
  }
  // Another card's number in the title goes before anything is priced. It is a
  // sale we left out like any other, and "every sale we left out" has to be true.
  const kept = new Set(guarded);
  excludedComps = [...excludedComps, ...comps.filter((c) => !kept.has(c)).map((c) => ({ ...c, totalPence: totalOf(c), exclusionReason: slabs.has(c) ? "graded" : elsewhere.has(c) ? "setMismatch" : early.has(c) ? "preorder" : wrongVersion(c) && numbered.includes(c) ? "otherVersion" : "nameMismatch" }))];
  const lead = ukLeads ? marketRec : rec;
  const leadUsed = lead ? lead.included || [] : [];
  const totals = leadUsed.map((c) => c.totalPence);

  return {
    rec: lead,
    marketRec,
    ukLeads,
    wide,
    allComps: all,
    // The same sales with the slabs still in: for anything that prices a grade.
    ukWithSlabs: splitByMarket(withSlabs, market).chosen,
    withSlabs,
    // rawPence ONLY. finalPence is a recommended LISTING price — floored at
    // £2.49 and rounded up a 50p charm ladder — which belongs to the business
    // app, where a listing floor is exactly right. This page answers "what is
    // this worth", and the ladder was quietly adding up to 30% on cheap cards:
    // against the Pulse best sellers, a third of which trade under £5, it put
    // our median at 1.11x their market price where the honest figure is 1.03x.
    pence: lead?.rawPence ?? null,
    marketPence: marketRec?.rawPence ?? null,
    used: leadUsed.length,
    marketUsed,
    viaName,
    // What the stamped copies of a promo printed twice went for, when they are the ones left out.
    stamped: versions && !askedStamped ? versions : null,
    lo: totals.length ? Math.min(...totals) : null,
    hi: totals.length ? Math.max(...totals) : null,
    excludedComps,
    excluded: excludedComps.length
  };
}

export default { priceCard, MIN_UK_SALES };
