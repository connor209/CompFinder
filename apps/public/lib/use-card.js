"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import CompFinderPricing from "@compfinder/core/pricing.js";
import { buildCompTokens, sameNumber } from "./tokens.js";
import { UK, splitByMarket } from "./markets.js";
import { settingsForCard } from "./settings.js";
import { priceCard } from "./price.js";
import { assessLiquidity, salesSince } from "./liquidity.js";
import { assessConfidence } from "./confidence.js";
import { groupExclusions, shortLabel } from "./exclusions.js";
import { bothSaid, conditionBands } from "./condition.js";
import { keptBands } from "./card-condition.js";
import { stripCondition } from "./condition-ask.js";
import { onlyVariant, splitVariant, variantQueryTerms, variantsPresent } from "./variants.js";
import { caveatsFor } from "./caveats.js";
import { isAuction, safeListings, saysRead } from "./listings.js";
import { foreignCount } from "./settings.js";
import { gradingSides } from "./grading.js";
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
export function seeded(initial, query, windowDays, known = null) {
  // Knowing the card is enough for its picture and name to be in the page.
  if (!initial || !initial.card || !initial.sold) return { status: "loading", query, stage: known ? "pricing" : "resolving", card: known };
  const card = initial.card;
  return {
    status: "ready",
    query,
    card,
    // Listings are deliberately absent: they are two hours fresh at best, and
    // a server-rendered "buy it today for" would be quoting something that may
    // have sold days ago — with an affiliate tag on it.
    derived: derive(card, card.q || query, deriveWindow(initial.sold, windowDays), { comps: [] }, windowDays),
    listingsPending: true,
    fromCache: initial.sold.fetchedAt || null
  };
}

/**
 * The last card answered, for the life of the page, with its ninety days of
 * sales. Going from 90 days to 30 used to throw away sales already on screen
 * and look the card up again. Empty on the server and on a first load, so what
 * a crawler gets doesn't change.
 */
let held = null;
const HOLD_MS = 10 * 60000;

/** Keep a card as soon as its sales are in; the listings land on it later. */
function keep(query, card, searchText, sold, pending) {
  const h = { query, card, searchText, sold, live: null, at: Date.now() };
  h.pending = pending.then((live) => {
    h.live = live;
    // Not looked up isn't "none for sale" either, but asking again would only be told the same.
    // Listings that failed to load aren't "none for sale": ask again next time.
    if (live.failed && held === h) held = null;
  });
  held = h;
}

const heldFor = (query) => (held && held.query === query && Date.now() - held.at < HOLD_MS ? held : null);

function stateFrom(h, windowDays) {
  const sold = deriveWindow(h.sold, windowDays);
  return {
    status: "ready", query: h.query, card: { ...h.card, q: h.searchText },
    derived: derive(h.card, h.searchText, sold, h.live || { comps: [] }, windowDays, h.query),
    listingsPending: !h.live,
    fromCache: h.sold.fetchedAt || null
  };
}

/** Under this many sales of the version asked for, eBay is asked for that version by name. */
const MIN_OWN = 3;

/**
 * A search for a card brings back mostly ordinary copies, so a reverse holo can
 * be left with one sale. Then, and only then, a second search says "reverse
 * holo". Whichever found more of them is the one the page uses.
 */
async function ownVersion(card, searchText, query, wide) {
  const { key } = splitVariant(query);
  if (key === "any") return wide;
  const counted = (res) => derive(card, searchText, res, { comps: [] }, DEFAULT_SOLD_WINDOW, query).used, have = counted(wide);
  if (have >= MIN_OWN) return wide;
  try {
    const own = await price([searchText, ...variantQueryTerms(key)].join(" "), true, DEFAULT_SOLD_WINDOW);
    return counted(own) > have ? own : wide;
  } catch { return wide; }
}

/** The card's best match, tried twice: one dropped request used to cost the page its picture. */
async function resolveCard(query) {
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(`/api/resolve?q=${encodeURIComponent(query)}`).then((r) => r.json());
      if (res?.ok) return res;
    } catch { /* tried again */ }
  }
  return null;
}

export function useCard(query, windowDays = DEFAULT_SOLD_WINDOW, initial = null, known = null) {
  const [state, setState] = useState(() => (heldFor(query) ? stateFrom(heldFor(query), windowDays) : null) || seeded(initial, query, windowDays, known));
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

    const h = attempt === 0 && heldFor(query);
    if (h) {
      setState(stateFrom(h, windowDays));
      if (!h.live) h.pending.then(() => { if (alive) setState(stateFrom(h, windowDays)); });
      return () => { alive = false; };
    }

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
      const pending = price(searchText, false, DEFAULT_SOLD_WINDOW, { interactive: false })
        .catch(() => ({ comps: [], failed: true }));
      keep(query, card, searchText, initial.sold, pending);
      pending.then((listings) => {
          if (!alive) return;
          setState({
            status: "ready",
            query,
            card,
            derived: derive(card, searchText, deriveWindow(initial.sold, windowDays), listings, windowDays, query),
            listingsPending: false,
            fromCache: initial.sold.fetchedAt || null
          });
        });
      return () => { alive = false; };
    }

    setState({ status: "loading", query, stage: known ? "pricing" : "resolving", card: known });

    (async () => {
      // A card the visitor clicked in the dropdown was already resolved once,
      // on the way here, and an address that names its card in full was looked
      // up with the page. Asking /api/resolve again costs half a second for an
      // answer we were handed. The handoff is single use and guarded on the
      // query, so it can only ever answer for its own card.
      let resolved = takeHandoff(query) || known;

      if (!resolved) {
        const res = await resolveCard(splitVariant(query).base);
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
        // Nothing found, or it couldn't be reached: carry on with the raw text.
      }

      // The condition comes off, or only sales with that very word in the title would count.
      const typed = stripCondition(query);
      const card = resolved || { name: typed, q: typed };
      const searchText = resolved ? queryForCard(resolved) : typed;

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
      const livePromise = price(searchText, false, DEFAULT_SOLD_WINDOW).catch(() => ({ comps: [], failed: true }));

      let sold, wide;
      try {
        wide = await ownVersion(card, searchText, query, await soldPromise);
        keep(query, card, searchText, wide, livePromise);
        sold = deriveWindow(wide, windowDays);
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
        listingsPending: true,
        fromCache: wide.fetchedAt || null
      });

      const listings = await livePromise;
      if (!alive) return;
      setState({
        status: "ready",
        query,
        card: { ...card, q: searchText },
        derived: derive(card, searchText, sold, listings, windowDays, query),
        listingsPending: false,
        fromCache: wide.fetchedAt || null
      });
    })();

    return () => { alive = false; };
  }, [query, windowDays, initial, known, attempt]);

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
  // A reverse holo or a ball pattern asked for by name is priced on its own sales alone.
  const variant = splitVariant(withQ.asked).key, own = onlyVariant(comps, variant, card.name);
  const priced = priceCard(withQ, own.mine);
  const excludedComps = [...priced.excludedComps, ...own.others.map((c) => ({ ...c, totalPence: c.itemPricePence + (c.postagePence || 0), exclusionReason: "otherVersion" }))];
  const rec = priced.rec;
  const used = rec ? rec.included || [] : [];

  // activeCount is what turns a rate into a wait: without it there is no
  // days-of-supply and no sell-through, which is how the old page said "the
  // listings up now would clear in about 12 days" and this one said nothing.
  // Counted from the guarded, UK-filtered live set below rather than the raw
  // response, so it's the same population the price used.
  const live = onlyVariant(liveRes.comps || [], variant, card.name), said = (c) => own.said.get(c._source) || live.said.get(c._source) || c.title;
  const liveGuarded = sameNumber(live.mine, card.number);
  const liveUkCount = splitByMarket(liveGuarded, UK).chosen.length;

  // How often the card sells is about every sale on eBay UK, wherever the
  // seller is, so it doesn't narrow when the price does.
  // Counted back from the day we looked, not from today: a price held six weeks
  // knows nothing of the sales since, and read as "Hard to sell, nothing recently".
  const looked = Date.parse(soldRes.fetchedAt) || Date.now();
  const missed = windowDays === DEFAULT_SOLD_WINDOW ? 0 : (Date.now() - looked) / 86400000;
  const liquidity = assessLiquidity({
    now: looked,
    used: (priced.wide.rec && priced.wide.rec.included) || [],
    response: soldRes,
    comps,
    activeCount: (liveRes.comps || []).length ? liveUkCount : null,
    windowDays: Math.max(1, windowDays - missed)
  });
  const since = salesSince(soldRes, comps, windowDays, looked);
  const confidence = assessConfidence({ rec, comps, windowDays, since });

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
    title: said(c),
    url: c._source && c._source.url,
    auction: isAuction(c),
    read: saysRead(c.title),
    bids: (c._source && c._source.bids) ?? null,
    condition: c.condition && c.condition !== "Unknown" ? c.condition : null
  }));
  const buyNow = listings.filter((l) => !l.auction);

  // What sellers picked from eBay's list, where we have looked. Not for a slab.
  // Those are of the ordinary copy, so not for another version either.
  const picked = settings.subjectGrade || variant !== "any" ? null : keptBands(soldRes.kept, priced.pence);
  const sides = gradingSides(priced, card, settings, tokens, picked);

  // A figure for each condition, but only where the comps can support one. On a
  // vintage card the gap is the whole story, and on a modern card there is none
  // at all, so nothing is shown. See lib/condition.js.
  // What sellers picked is better evidence than titles, so it wins.
  const bands = picked || conditionBands(used, settings, tokens, card.number, card.set);
  const everyone = priced.ukLeads ? conditionBands(priced.wide.rec?.included, settings, tokens, card.number, card.set) : null;
  // What the line about condition is written from, whichever one is picked (condition.js).
  const conditions = settings.subjectGrade || priced.pence == null ? null : { bands, abroad: everyone, close: !bands && bothSaid(used) };

  const sales = used
    .map((c) => ({
      pence: c.totalPence ?? c.itemPricePence,
      endedAt: c._source && c._source.endedAt,
      t: c._source && c._source.endedAt ? new Date(c._source.endedAt).getTime() : 0,
      title: said(c),
      condition: c.condition && c.condition !== "Unknown" ? c.condition : null,
      url: c._source && c._source.url,
      askedPence: c._source?.askedPence || null
    }))
    .sort((a, b) => b.t - a.t);

  const base = {
    marketPence: priced.pence,
    // Whose sales that is: UK sellers alone once enough of them sold (MIN_UK_SALES),
    // everyone otherwise. The other figure is shown beside it, because
    // they routinely differ by a third and hiding that helps nobody.
    ukLeads: priced.ukLeads,
    ukPence: priced.marketPence,
    marketUsed: priced.marketUsed,
    widePence: priced.wide.pence,
    wideUsed: priced.wide.used,
    bands,
    conditions,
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
    variant,
    sales,
    listings,
    // False when we never found out what's for sale, which isn't the same as nothing.
    listingsKnown: !liveRes.failed && !liveRes.skipped,
    // Only something you can pay for now. The price on an auction is the bid so
    // far, and "buy one today for" a bid is a promise nobody can keep.
    cheapest: buyNow[0] || null,
    buyNowCount: buyNow.length,
    hiddenAuctions: safe.hiddenAuctions,
    // Counted, not hidden. "16 listings" turning into "12" with no explanation
    // reads as the page having found less than it did, and the reason is worth
    // saying: these were too cheap to be this card.
    suppressedListings: safe.suppressed,
    listingFloorPence: safe.floorPence,
    liquidity,
    confidence,
    exclusions: groupExclusions(excludedComps),
    // The same sales, dated, for the bars under the chart.
    leftOut: excludedComps.map((c) => ({
      pence: c.totalPence ?? c.itemPricePence,
      t: c._source && c._source.endedAt ? new Date(c._source.endedAt).getTime() : 0,
      why: shortLabel(c.exclusionReason)
    })).filter((x) => x.t),
    excludedCount: priced.excluded + own.others.length,
    viaName: priced.viaName,
    stamped: priced.stamped,
    lo: priced.lo,
    hi: priced.hi,
    windowDays,
    since,
    // Judged the way this page would judge them if the slab were the card asked
    // about, so the strip and "Is it worth grading?" quote one set of figures.
    graded: sides.tiers,
    rawSide: sides.raw,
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
