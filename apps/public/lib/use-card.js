"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import CompFinderPricing from "@compfinder/core/pricing.js";
import { buildCompTokens, dropWrongSetTotal, dropWrongNumerator } from "./tokens.js";
import { UK, splitByMarket } from "./markets.js";
import { settingsForCard } from "./settings.js";
import { priceCard } from "./price.js";
import { assessLiquidity } from "./liquidity.js";
import { assessConfidence } from "./confidence.js";
import { groupExclusions, shortLabel } from "./exclusions.js";
import { conditionBands } from "./condition.js";
import { variantsPresent } from "./variants.js";
import { caveatsFor } from "./caveats.js";
import { safeListings } from "./listings.js";
import { foreignCount } from "./settings.js";
import { rawSide, slabTiers } from "./grading.js";
import { challengeAvailable, ensurePass, lastChallengeFailure } from "./turnstile-client.js";
import { DEFAULT_SOLD_WINDOW, deriveWindow } from "./windows.js";
// Defined in card-query.js, not here: the sitemap, the card page and the
// warmer all build this same string on the server, and this file is "use
// client". Re-exported so existing callers are unchanged.
import { queryForCard } from "./card-query.js";
import { take as takeHandoff } from "./card-handoff.js";

export { queryForCard };

/**
 * Everything a card page needs, from a query string.
 *
 * Both the answer and the workings run off this, so the two screens can never
 * disagree about how many sales there were or which ones counted — the
 * workings exist to show the arithmetic behind the answer, and a second
 * fetching path would eventually make them arithmetic about different things.
 * The window is a caller's argument for the same reason: it is in the URL, and
 * both screens read it from there rather than each holding their own default.
 *
 * The sold window is cached server-side for 24 hours, so the second screen's
 * fetch costs nothing upstream.
 */

/**
 * How many solved challenges one price request may spend before giving up.
 *
 * Two, not one, and the second is the mobile fix. A pass is bound to the
 * network it was earned on, and a phone's egress address can move between
 * solving the challenge and asking for the price — carrier CGNAT rotation, or
 * a dual-stack handset answering one request over IPv4 and the next over IPv6.
 * At one round that second challenge was terminal: the request threw with the
 * server's "Just checking you're human — one moment" as its message, and the
 * card page printed that under NO LUCK. Which is the one thing it isn't — the
 * check hadn't failed, it had been asked twice.
 *
 * Bounded, because a pass that never sticks has something else wrong with it
 * and a loop of challenges is a worse answer than saying so.
 */
const CHALLENGE_ROUNDS = 2;

/** The pricing error that means "the human check is what stopped us". */
function challengeError() {
  const err = new Error(
    "We couldn't finish the quick check that you're a person. That's usually a blocked script or a shaky connection rather than anything about this card."
  );
  err.needsChallenge = true;
  // Carried out to the screen as small print. There is no analytics here, so
  // the only route from "it fails on someone's phone" to knowing why is the
  // person reading it back — and the reasons look nothing alike once named.
  err.diagnostic = lastChallengeFailure();
  return err;
}

/**
 * @param opts.round        how many challenges this request has already spent.
 * @param opts.interactive  may a challenge take over the screen? False for a
 *   call whose result only enriches a page that is already answering.
 */
export async function price(query, sold, windowDays, opts = {}) {
  const { round = 0, interactive = true } = opts;
  const res = await fetch("/api/price", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, sold, soldAfterDays: windowDays })
  }).then((r) => r.json());

  if (!res.ok) {
    // The bot check asks only on a cache miss; solving it and coming back is a
    // normal path, not an error.
    if (res.needsChallenge && challengeAvailable()) {
      if (round < CHALLENGE_ROUNDS && (await ensurePass({ interactive }))) {
        return price(query, sold, windowDays, { round: round + 1, interactive });
      }
      // The server's copy is an interstitial — "one moment" — written for the
      // instant before a challenge appears. It is not a thing to leave on
      // screen as the final word, so it never reaches the page.
      throw challengeError();
    }
    throw new Error(res.error || "Pricing request failed.");
  }
  return res;
}

/**
 * The ready state the server can hand us, built from a cache entry it read
 * before this component existed. Seeding useState with it — rather than
 * setting it in an effect — is the whole point: the effect runs in the
 * browser, so anything it produces is invisible to a crawler, and the price
 * has to be in the HTML that leaves the server.
 */
export function seeded(initial, query, windowDays) {
  if (!initial || !initial.card || !initial.sold) return { status: "loading", query, stage: "resolving" };
  const card = initial.card;
  return {
    status: "ready",
    query,
    card,
    // Listings are deliberately absent: they are two hours fresh at best, and
    // a server-rendered "buy it today for" would be quoting something that may
    // have sold days ago — with an affiliate tag on it.
    derived: derive(card, card.q || query, initial.sold, { comps: [] }, windowDays),
    listingsPending: true,
    fromCache: initial.sold.fetchedAt || null
  };
}

export function useCard(query, windowDays = DEFAULT_SOLD_WINDOW, initial = null) {
  const [state, setState] = useState(() => seeded(initial, query, windowDays));
  // Bumping this re-runs the effect below with everything else unchanged,
  // which is the whole of "try again". A failed search used to have no route
  // out but the home page, and on the failure that prompted this — the human
  // check — going back and searching the same card again lands on the same
  // wall.
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!query) return undefined;
    let alive = true;

    // Served from cache by the server: the sold half is already on screen and
    // correct, so the only thing still missing is what's listed right now.
    // Skipping the resolve and the sold fetch is what keeps a crawler — and a
    // reader — from costing an upstream request for an answer we already had.
    if (initial && initial.card && initial.sold) {
      const card = initial.card;
      const searchText = card.q || query;
      // The window is meaningless to live listings, and passing it would key
      // the same listings under two cache entries.
      // Silent or not at all: the sold answer is already on screen, and the
      // listings behind "buy it today for" are not worth a checkbox.
      price(searchText, false, DEFAULT_SOLD_WINDOW, { interactive: false })
        .catch(() => ({ comps: [] }))
        .then((listings) => {
          if (!alive) return;
          setState({
            status: "ready",
            query,
            card,
            derived: derive(card, searchText, initial.sold, listings, windowDays, query),
            listingsPending: false,
            fromCache: initial.sold.fetchedAt || null
          });
        });
      return () => { alive = false; };
    }

    setState({ status: "loading", query, stage: "resolving" });

    (async () => {
      // A card the visitor clicked in the dropdown was already resolved once,
      // on the way here. Asking /api/resolve to work it out again costs half a
      // second of the critical path for an answer we were handed. Single use
      // and guarded on the query, so it can only ever answer for its own card.
      // A card the visitor clicked in the dropdown was already resolved once,
      // on the way here. Asking /api/resolve to work it out again costs half a
      // second of the critical path for an answer we were handed. Single use
      // and guarded on the query, so it can only ever answer for its own card.
      let resolved = takeHandoff(query);

      if (!resolved) {
        try {
          const res = await fetch(`/api/resolve?q=${encodeURIComponent(query)}`).then((r) => r.json());
          const candidates = (res && res.candidates) || [];
          // One confident hit prices straight away; anything else is a question
          // for the visitor, because guessing between two printings of the same
          // number is how you price a £200 card at 60p.
          if (candidates.length && (res.confident || candidates.length === 1)) {
            resolved = candidates[0];
          } else if (candidates.length) {
            if (alive) setState({ status: "choose", query, candidates, fuzzy: !!res.fuzzy });
            return;
          }
        } catch {
          /* the resolver is an optimisation, not a gate — fall through to raw text */
        }
      }

      const card = resolved || { name: query, q: query };
      const searchText = resolved ? queryForCard(resolved) : query;

      // The loading copy advances here rather than on a timer, because this is
      // a real event: the card is settled and the only thing left is the
      // fetch. A card handed over by the dropdown reaches it immediately,
      // which is correct — nothing was resolved, so nothing should claim to
      // have been.
      if (alive) setState({ status: "loading", query, stage: "pricing", card: resolved || null });

      // BOTH REQUESTS GO OUT AT ONCE, and the price renders on the sold one.
      //
      // Awaiting them in turn cost a cold card fourteen seconds of spinner —
      // resolve 1.0s, then sold 5.2s, then live 7.7s, summed — where the two
      // price calls have nothing to do with each other and the sold set is the
      // only one the page can't draw without. Fired together and rendered on
      // the first, the same card is readable in about six.
      // The WIDE window is always what gets asked for, then narrowed. Thirty
      // days is a subset of ninety, the warmer only fills ninety, and asking
      // for a subset we already hold costs a request, several seconds and a bot
      // check on a toggle the visitor expects to be instant.
      const soldPromise = price(searchText, true, DEFAULT_SOLD_WINDOW);
      // Live listings ignore the window; passing the default keeps them on one
      // cache entry rather than one per window.
      const livePromise = price(searchText, false, DEFAULT_SOLD_WINDOW).catch(() => ({ comps: [] }));

      let sold;
      try {
        sold = await soldPromise;
        if (windowDays !== DEFAULT_SOLD_WINDOW) {
          // Only a capped set has to be fetched properly. That costs a second
          // request where the old code cost one — the trade is deliberate,
          // because the uncapped majority now cost none at all.
          sold = deriveWindow(sold, windowDays) || (await price(searchText, true, windowDays));
        }
      } catch (err) {
        // Swallow the live one too, or an unhandled rejection follows the
        // failure out.
        livePromise.catch(() => {});
        // needsChallenge travels with the error so the screen can offer another
        // go at the check rather than treating it as a verdict about the card.
        if (alive) setState({
          status: "error",
          query,
          error: err.message,
          needsChallenge: !!err.needsChallenge,
          diagnostic: err.diagnostic || null
        });
        return;
      }
      if (!alive) return;

      // Everything except what's listed right now. The hero says "sells for"
      // until the listings land, then becomes "buy it today for" — a true
      // statement at each moment rather than a number that changes under a
      // fixed label.
      setState({
        status: "ready",
        query,
        card: { ...card, q: searchText },
        derived: derive(card, searchText, sold, { comps: [] }, windowDays, query),
        listingsPending: true
      });

      const listings = await livePromise;
      if (!alive) return;
      setState({
        status: "ready",
        query,
        card: { ...card, q: searchText },
        derived: derive(card, searchText, sold, listings, windowDays, query),
        listingsPending: false
      });
    })();

    return () => { alive = false; };
  }, [query, windowDays, initial, attempt]);

  return useMemo(() => ({ ...state, retry }), [state, retry]);
}

/**
 * The whole read of one card, in one pure function so it can be reasoned about
 * (and, later, tested) without a browser.
 *
 * `asked` is what the VISITOR typed, and it is not the same string as
 * `searchText`. Once a card resolves, searchText becomes the canonical
 * "name number set" — that is the point of it, since the cache is keyed on
 * its hash — and anything the visitor said ABOUT their copy rather than about
 * the card is gone by then. A grade is exactly that: "PSA 10 Umbreon VMAX
 * 215/203" and "Umbreon VMAX 215/203" are one search for eBay and two
 * different questions from the person asking.
 *
 * So the grade rides alongside rather than in the query, which also means it
 * costs nothing: both searches hit the same cache entry and the same comps,
 * and only the filtering differs.
 */
export function derive(card, searchText, soldRes, liveRes, windowDays = DEFAULT_SOLD_WINDOW, asked = null) {
  const withQ = { ...card, q: searchText, asked: asked ?? card.asked ?? searchText };
  const comps = soldRes.comps || [];
  const priced = priceCard(withQ, comps);
  const rec = priced.rec;
  const used = rec ? rec.included || [] : [];

  // activeCount is what turns a rate into a wait: without it there is no
  // days-of-supply and no sell-through, which is how the old page said "the
  // listings up now would clear in about 12 days" and this one said nothing.
  // Counted from the guarded, UK-filtered live set below rather than the raw
  // response, so it's the same population the price used.
  const liveGuarded = dropWrongNumerator(
    dropWrongSetTotal(liveRes.comps || [], card.number), card.number
  );
  const liveUkCount = splitByMarket(liveGuarded, UK).chosen.length;

  const liquidity = assessLiquidity({
    used,
    response: soldRes,
    comps,
    activeCount: (liveRes.comps || []).length ? liveUkCount : null,
    windowDays
  });
  const confidence = assessConfidence({ rec, comps, windowDays, market: UK });

  // Active listings get the same name/number/set treatment as sold comps.
  // Scoring them with no tokens is why an early "buy one now" was offering
  // £2.60 copies of a different card.
  const settings = settingsForCard(withQ);
  const tokens = buildCompTokens({ name: card.name, number: card.number }, searchText);
  const liveUk = splitByMarket(liveGuarded, UK).chosen;
  const liveRec = liveUk.length
    ? CompFinderPricing.recommend(liveUk, settings, tokens, "active", card.number, card.set)
    : null;

  // What survives matching is not yet what we may show. The hero is the
  // CHEAPEST of these, so a single wrong listing is the headline rather than a
  // rounding error — see lib/listings.js for the £44.75 Umbreon this fixes.
  // The floor is measured against the price the page itself is showing, so it
  // has to be computed before the listings are trimmed to it.
  const safe = safeListings({
    candidates: (liveRec && liveRec.included) || [],
    number: card.number,
    soldPence: priced.pence,
    soldUsed: used.length
  });

  const listings = safe.listings.map((c) => ({
    itemPence: c.itemPricePence,
    postagePence: c.postagePence || 0,
    totalPence: c.totalPence ?? c.itemPricePence,
    title: c.title,
    url: c._source && c._source.url,
    condition: c.condition && c.condition !== "Unknown" ? c.condition : null
  }));

  // The rest of the market, beside the UK figure. Both are real answers to
  // "what's it worth" and they routinely differ by a third — showing only one
  // hides the fact that there IS a difference.
  const { chosen: ukComps, rest: restComps } = splitByMarket(
    dropWrongNumerator(dropWrongSetTotal(comps, card.number), card.number), UK
  );
  const ukRec = ukComps.length
    ? CompFinderPricing.recommend(ukComps, settings, tokens, "sold", card.number, card.set)
    : null;
  const restRec = restComps.length
    ? CompFinderPricing.recommend(restComps, settings, tokens, "sold", card.number, card.set)
    : null;

  // Two condition figures, but only where the comps can support them. On a
  // vintage card the gap is the whole story — Meganium ex EX Unseen Forces is
  // £167 Near Mint against £54 played — and on a modern card there is no gap
  // at all, so nothing is shown. See lib/condition.js.
  const bands = conditionBands(used, settings, tokens, card.number, card.set);

  const sales = used
    .map((c) => ({
      pence: c.totalPence ?? c.itemPricePence,
      endedAt: c._source && c._source.endedAt,
      t: c._source && c._source.endedAt ? new Date(c._source.endedAt).getTime() : 0,
      title: c.title,
      condition: c.condition && c.condition !== "Unknown" ? c.condition : null,
      url: c._source && c._source.url
    }))
    .sort((a, b) => b.t - a.t);

  const base = {
    marketPence: priced.pence,
    ukPence: ukRec ? ukRec.rawPence : null,
    marketUsed: ukRec ? (ukRec.included || []).length : 0,
    restPence: restRec ? restRec.rawPence : null,
    restUsed: restRec ? (restRec.included || []).length : 0,
    bands,
    gradedTiers: rec ? (rec.graded || []).length : 0,
    // The search asked about a SLAB, so the answer is about a slab: raw copies
    // were excluded rather than the other way round. The page has to say so —
    // a graded figure looks like an ordinary one and is several times bigger.
    subjectGrade: settings.subjectGrade || null,
    foreign: foreignCount(comps),
    variantsHere: variantsPresent(comps),
    rec,
    used: used.length,
    usedComps: used,
    sales,
    listings,
    cheapest: listings[0] || null,
    // Counted, not hidden. "16 listings" turning into "12" with no explanation
    // reads as the page having found less than it did, and the reason is worth
    // saying: these were too cheap to be this card.
    suppressedListings: safe.suppressed,
    listingFloorPence: safe.floorPence,
    liquidity,
    confidence,
    exclusions: groupExclusions((rec && rec.excluded) || []),
    // The same sales, dated, for the crosses under the chart.
    leftOut: ((rec && rec.excluded) || []).map((c) => ({
      pence: c.totalPence ?? c.itemPricePence,
      t: c._source && c._source.endedAt ? new Date(c._source.endedAt).getTime() : 0,
      why: shortLabel(c.exclusionReason)
    })).filter((x) => x.t),
    excludedCount: rec ? (rec.excluded || []).length : 0,
    viaName: priced.viaName,
    lo: priced.lo,
    hi: priced.hi,
    windowDays,
    // Judged the way this page would judge them if the slab were the card asked
    // about, so the strip and "Is it worth grading?" quote one set of figures.
    graded: slabTiers([...ukComps, ...restComps], settings, tokens, card.number),
    rawSide: rawSide({ bands, pence: priced.pence, used: used.length, viaName: priced.viaName }),
    // The most recent sale that actually counted. The product is named after
    // it, and until now it only appeared on the workings screen. sales is
    // already newest-first, so this is the head of it and never a second sort.
    lastComp: sales[0] || null
  };

  // Caveats need the finished picture, so they come last rather than being
  // threaded through every branch above.
  return { ...base, caveats: caveatsFor({ rec, derived: base, card }) };
}

export default { useCard, derive, queryForCard, seeded };
