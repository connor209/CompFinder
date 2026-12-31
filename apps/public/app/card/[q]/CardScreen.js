"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import CompFinderPricing from "@compfinder/core/pricing.js";
import { epnLink, relFor } from "@compfinder/core/epn.js";
import { ebaySearchUrl } from "@compfinder/core/marketplace.js";
import { cardCustomId } from "@/lib/epn-tag";
import { assessAsk } from "@/lib/verdict";
import { useCard, queryForCard } from "@/lib/use-card";
import { rememberSearch } from "@/lib/recent-searches";
import { carryGrade } from "@/lib/grade-ask";
import { remember as rememberHandoff } from "@/lib/card-handoff";
import { CONDITION_CHOICES, conditionFromParam, conditionName } from "@/lib/condition-ask";
import { conditionLine, pickedPrice, pricedCount } from "@/lib/condition";
import { SOLD_WINDOWS, cardHref, windowFromParam } from "@/lib/windows";
import { splitVariant, variantByKey, withVariant } from "@/lib/variants";
import { PRINTING_KEYS } from "@/lib/printings";
import { CardArt, Crumb, SearchProgress, gbp } from "../../ui";
import { shareLink, shareWords } from "@/lib/share-link";
import { siteUrl } from "@/lib/indexing";
import ShareButton from "../../ShareButton";
import { TrayButton } from "../../PostTray";
import KeepButtons from "../../KeepButtons";
import GuidePanel from "./GuidePanel";
import VersionsPanel from "./VersionsPanel";
import SalesChart from "./SalesChart";
import SaleLink, { hasListing } from "../../SaleLink";
import { loneHigh } from "@/lib/grading";
import GradingPanel from "./GradingPanel";
import { Info, H2 } from "../../Info";
import { AdNote, Note, PageHead } from "../../Brand";
import { Pct } from "../../Pct";
import { longDate, money } from "@/lib/market/format";
import { mostPaid, soldMove } from "@/lib/sold-stats";

function when(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function CardScreen({ query, initial = null, known = null, set = null, siblings = [], pokemon = [], articles = [] }) {
  // The window comes from the URL, and the workings link has to carry it or it
  // would explain a different number. Changing it narrows the sales already
  // here (use-card.js), so the address is changed in place without asking the
  // server for the page again.
  const said = useSearchParams(), days = windowFromParam(said.get("days")), condition = conditionFromParam(said.get("condition"));
  const show = (w, c) => window.history.replaceState(null, "", cardHref(query, w, "", c));
  // `initial` is a cached price the server already read, so the first paint
  // (and the HTML a crawler gets) carries the answer rather than a spinner.
  const state = useCard(query, days, initial, known);

  // Recorded HERE rather than at the search box, because this is the one place
  // every route in arrives at: the dropdown, a typed query, a chip, a set
  // page, a sibling link, a pasted URL. Recording at the box would have caught
  // the first of those and none of the rest. Only a card that actually
  // resolved counts — a search that failed is not somewhere to send someone
  // back to. The effect can run twice as the listings land; the store dedupes
  // on the query, so a second write moves the row rather than adding one.
  const readyCard = state.status === "ready" ? state.card : null;
  useEffect(() => {
    if (readyCard) rememberSearch(readyCard, query);
  }, [readyCard, query]);

  if (state.status === "loading") {
    // Laid out like the answer, so the picture and the name are already where
    // they will stay, and it is plain which card is being looked up.
    const c = state.card, variant = splitVariant(query).key;
    if (c?.id) return (
      <main className="cardpage"><div className="screen">
        <div className="cd-left"><div className="cd-pic"><CardArt src={c.image} alt={c.name} className="lg" big /></div></div>
        <div className="cd-right">
          <CardHead card={c} set={set} variant={variant} />
          <VersionsPanel id={c.id} q={queryForCard(c)} on={variant} days={days} condition={condition} />
          <section className="cd-price"><SearchProgress stage={state.stage} days={days} /></section>
          {/* The eBay search takes several seconds. Show what we already hold meanwhile. */}
          {variant === "any" && <div className="cd-rest"><GuidePanel id={c.id} early /></div>}
        </div>
      </div></main>
    );
    return (
      <main>
        <Crumb label={query} />
        <div className="sheet narrow"><div className="screen"><SearchProgress stage={state.stage} days={days} /></div></div>
      </main>
    );
  }

  if (state.status === "choose") return <WhichOne query={query} candidates={state.candidates} fuzzy={state.fuzzy} condition={condition} />;
  if (state.status === "error") {
    // A failed search is nearly always worth one more attempt — a shed request,
    // a wobbly upstream, a human check that didn't complete — and until now the
    // only way to make one was to leave the page. Worse on the human check,
    // where the server's "one moment" landed under NO LUCK as if the card were
    // the problem, so the heading says which of the two this is.
    return (
      <main>
        <Crumb label={query} />
        <PageHead title={state.needsChallenge ? "Still there?" : "No luck"} />
        <div className="sheet narrow"><div className="screen">
          <Note>{state.error}</Note>
          <AdNote style={{ marginTop: 18 }} />
          <p><a className="link" href={ebaySearchUrl(query, { sold: false, customId: cardCustomId("buy-error", state.card || {}) })} target="_blank"
                rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}>Look for it on eBay instead</a></p>
          <p className="keep" style={{ marginTop: 22 }}>
            <button type="button" className="btn" onClick={state.retry}>Try again</button>
            <Link className="btn ghost" href="/">Try another card</Link>
          </p>
          {/* Small print, and it earns its place: this site has no analytics
              by promise, so a check that fails on a stranger's phone is
              otherwise invisible to us. The codes tell the causes apart. */}
          {state.diagnostic && (
            <p className="micro" style={{ marginTop: 18 }}>Check reported: {state.diagnostic}</p>
          )}
        </div></div>
      </main>
    );
  }

  return (
    <Answer query={query} card={state.card} d={state.derived} set={set} siblings={siblings} pokemon={pokemon} articles={articles} pending={state.listingsPending} lookedUp={state.fromCache}
            days={days} condition={condition} show={show} />
  );
}

/** The name, and which set and version, the same while it loads and after. */
function CardHead({ card, set, variant }) {
  return (
    <header className="cd-head">
      <h1>{card.name}</h1>
      <p>
        {[set ? <a key="set" href={`/set/${set.slug}`}>{set.name}</a> : card.set, card.number, card.rarity, variant !== "any" && variantByKey(variant).label]
          .filter(Boolean).map((part, i) => <span key={i}>{i > 0 && ", "}{part}</span>)}
      </p>
    </header>
  );
}

/* -------------------------------------------------------------------------
   Screen 2 — which one?
------------------------------------------------------------------------- */
function WhichOne({ query, candidates, fuzzy, condition }) {
  const router = useRouter();
  const number = candidates[0] && candidates[0].number;
  const count = candidates.length;
  const spelled = ["", "One", "Two", "Three", "Four", "Five", "Six"][count] || String(count);

  // carryGrade: the visitor may have typed a grade into the search that led
  // here, and picking which printing they meant is not withdrawing that
  // question. The handoff saves the pick a second resolve, same as the
  // dropdown's does.
  const go = (c) => {
    rememberHandoff(c);
    router.push(cardHref(carryGrade(query, queryForCard(c)), null, "", condition));
  };
  const name = candidates[0] ? candidates[0].name : query;

  return (
    <main>
      <Crumb label={query} />
      <PageHead title={`Which ${name}?`}>
          {fuzzy
            ? <>Nothing matched exactly. Tap the one that looks like your card.</>
            : !candidates.every((c) => c.number === number) ? <>There&rsquo;s more than one. Tap the one that matches your card.</>
            : <>{spelled} sets print a {number}. Match your card&rsquo;s set symbol.</>}
      </PageHead>
      <div className="sheet"><div className="screen">
        <div className="gallery">
          {candidates.map((c) => (
            <button key={c.id} type="button" className="shelf" onClick={() => go(c)}>
              <span className="stand"><CardArt src={c.image} alt={c.name} /></span>
              <b>{c.name}</b>
              <span>{[c.set, c.number].filter(Boolean).join(" ")}</span>
              <span>{[c.rarity, c.language && c.language !== "English" ? `${c.language} print` : null].filter(Boolean).join(", ")}</span>
            </button>
          ))}
        </div>

        <p className="micro" style={{ margin: "26px 0 0" }}>
          Not sure? Match the tiny number in the bottom corner.
        </p>
      </div></div>
    </main>
  );
}

/* -------------------------------------------------------------------------
   Screen 3 — the answer
------------------------------------------------------------------------- */
function Answer({ query, card, d, set = null, siblings = [], pokemon = [], articles = [], pending, lookedUp, days, condition: asked, show }) {
  const [ask, setAsk] = useState("");

  const askPence = useMemo(() => {
    const n = parseFloat(String(ask).replace(/[^0-9.]/g, ""));
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
  }, [ask]);

  // The price for the condition they picked is THE price here: the big number, what an
  // offer is judged against and what gets shared. Every condition together otherwise.
  const version = d.variant === "any" ? null : variantByKey(d.variant).label;
  const condition = d.conditions ? asked : null, one = pickedPrice(condition, d.bands);
  const marketPence = one ? one.pence : d.marketPence;

  const verdict = useMemo(
    () => (askPence
      ? assessAsk({ askPence, comps: one ? [] : d.usedComps, marketPence, liquidity: d.liquidity })
      : null),
    [askPence, d, marketPence]
  );

  const cheapest = d.cheapest;
  const workings = cardHref(query, days, "/workings", asked);
  // Every outbound eBay link reports which card it was on, not just which
  // module — the EPN dashboard is the only per-page traffic signal this site
  // has, and "which sets earn" is what decides what gets published next.
  const tag = (slot) => cardCustomId(slot, card);
  // What the shareable PNG is drawn from. Sold figures only — see
  // lib/share-card.js for why "buy it today for" is deliberately absent from
  // an image that will still be legible in a thread six months from now.
  const sharePayload = {
    query,
    card: { name: version ? `${card.name} (${version})` : card.name, set: card.set, number: card.number, image: card.image },
    marketPence,
    used: one ? one.used : d.used,
    uk: d.ukLeads || !!(one && d.bands.picked),
    windowDays: one && d.bands.picked ? 90 : days,
    since: one ? null : d.since,
    condition: one ? condition : null,
    lastSale: !one && d.sales && d.sales[0]
      ? { pence: d.sales[0].pence, endedAt: d.sales[0].endedAt }
      : null
  };
  // card.q has any grade taken off, and somebody pricing a PSA 10 wants to see PSA 10s.
  const wanted = card.q ? carryGrade(query, withVariant(card.q, d.variant)) : query;
  const searchUrl = ebaySearchUrl(wanted, { sold: false, customId: tag("buy-see-all") });

  const move = days >= 90 && !one ? soldMove(d.sales) : null;
  const name = [card.name, card.number].filter(Boolean).join(" ");

  // Whether the price at the top is for the version the picker has lit: nothing else asked for by name.
  const ordinary = !/\b(?:rev(?:erse)?|ball|pokeball|masterball|cosmos|cracked|stamp(?:ed)?|staff|prerelease|edition|shadowless)\b/i.test(splitVariant(query).base.toLowerCase().replace(String(card.name || "").toLowerCase(), " "));
  const paid = mostPaid(d.sales);
  // Raw copies by condition, then slabs: one strip, because "what if mine is
  // played, or graded?" is one question. None of the slabs feed the price above.
  const kinds = [
    ...(pricedCount(d.bands) ? CONDITION_CHOICES.map(([key, label]) => ({ label, why: d.bands.why[key], pence: d.bands.by[key]?.pence, n: d.bands.by[key]?.used, last: d.bands.by[key]?.last })) : []),
    ...d.graded.slice(0, 8).map((g) => (loneHigh(g, d.graded) ? { label: g.label, pence: null, why: "lone" } : { label: g.label, pence: g.medianPence, n: g.count }))
  ];
  const about = d.conditions && conditionLine(condition, d.bands, d.conditions.abroad, d.conditions.close);
  const listedSales = d.sales.slice(0, 6);

  return (
    <main className="cardpage"><div className="screen">
      <div className="cd-left">
        <div className="cd-pic"><CardArt src={card.image} alt={card.name} className="lg" big /></div>

        <div className="cd-buy">
          <AdNote />
          {cheapest && cheapest.url ? (
            <a className="cta" href={epnLink(cheapest.url, { customId: tag("buy-hero") })}
               target="_blank" rel={relFor(cheapest.url, "noopener noreferrer")}>
              Buy one today for {gbp(cheapest.totalPence)}
            </a>
          ) : pending || !d.listingsKnown ? (
            // What's listed right now takes a few seconds longer than the sold
            // figure. The search is ready at once, so the button works meanwhile.
            <a className="cta" href={ebaySearchUrl(wanted, { sold: false, customId: tag("buy-wait") })} target="_blank"
               rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}>See it on eBay</a>
          ) : (
            // Nothing to buy is a real state: the useful next move is a
            // standing eBay search rather than a dead button.
            <a className="cta" href={searchUrl} target="_blank"
               rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}>
              {d.listings.length > 0 ? "Only auctions right now. See them on eBay" : "None for sale. Watch for one on eBay"}
            </a>
          )}
          {(cheapest || pending) && <p className="disclosure">
            {!cheapest && <>Finding the cheapest one you can buy now&hellip;</>}
            {cheapest?.read && <b>The seller says to read the description first. </b>}
            {cheapest && <>Cheapest of {d.buyNowCount} in the UK, {cheapest.postagePence ? <>including {gbp(cheapest.postagePence)} postage</> : "with free postage"}. </>}
          </p>}
          <KeepButtons card={{ ...card, q: card.q || query }} printing={PRINTING_KEYS.includes(d.variant) ? d.variant : "plain"} />
          <TrayButton id={card.id} className="btn ghost tray-one" />
        </div>

        <div className="cd-side">
          <section>
            <H2 about="this" info="Type what they’re asking and we’ll tell you how it compares.">Being offered one?</H2>
            <div className="askrow">
              <label className="askbox">£
                <input
                  value={ask}
                  onChange={(e) => setAsk(e.target.value.replace(/[^0-9.]/g, ""))}
                  inputMode="decimal"
                  aria-label="The price you are being asked"
                  placeholder="0"
                />
              </label>
              <span className="verdict" data-tone={verdict ? verdict.tone : undefined} aria-live="polite">{verdict ? verdict.call : ""}</span>
            </div>
            {askPence && <p className="micro">{d.listingsKnown && !pending ? onlineLine(askPence, cheapest) : null} {verdict ? verdict.notes[0] : null}</p>}
          </section>
          {d.marketPence != null && (
            <section>
              <h2>Send the price to someone</h2>
              <ShareButton
                payload={sharePayload}
                link={shareLink({ site: siteUrl(), query, q: card.q, days, condition: one ? condition : null })}
                words={shareWords({ ...sharePayload, looked: lookedUp })}
                filename={`lastcomp-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "card"}.png`}
              />
            </section>
          )}
        </div>
      </div>

      <div className="cd-right">
        <CardHead card={card} set={set} variant={d.variant} />
        {card.id && !d.subjectGrade && <VersionsPanel id={card.id} q={card.q && card.id ? card.q : query} on={d.variant} days={days} condition={asked} seen={d.variantsHere}
          headline={ordinary && d.marketPence != null ? { pence: d.marketPence, used: d.used, all: !d.ukLeads } : null} />}

        <section className="cd-price">
          <span className="seg">
            {SOLD_WINDOWS.map((w) => <button key={w} type="button" aria-pressed={w === days} onClick={() => show(w, asked)}>{w} days</button>)}
          </span>
          {d.conditions && (
            <label className="pick"><span>Condition</span>
              <select value={condition || ""} onChange={(e) => show(days, e.target.value)}>
                <option value="">Any</option>
                {CONDITION_CHOICES.map(([key, name]) => <option key={key} value={key}>{name}{pickedPrice(key, d.bands) ? "" : d.bands?.why[key] === "few" ? " (too few sales)" : " (no price)"}</option>)}
              </select>
            </label>
          )}
          {d.marketPence != null ? (
            <div className="price">
              <div>
                <p className="price-l">{d.subjectGrade ? "This slab usually sells for" : one ? `${conditionName(condition)} copies usually sell for` : version ? `${version} copies usually sell for` : "Usually sells for"}{sharePayload.uk && " in the UK"} <Info about="this price">
                  {one ? <span>{d.bands.picked ? `What copies like that sold for on eBay in 90 days, postage included. The condition is what the seller picked from eBay’s list.` : `What copies like that sold for on eBay in the last ${days} days, postage included. Only sellers who gave a condition count.`}</span> : <>
                  <span>{d.subjectGrade ? "What slabs of this card" : "What this card"} sold for on eBay in the last {days} days, postage included. Newer sales count for more. Bundles, fakes, damaged copies{d.subjectGrade ? " and raw ones" : " and slabs"} are left out.</span>
                  {d.ukLeads && d.wideUsed > d.used && d.widePence != null && <span>With overseas sellers too, <b>{gbp(d.widePence)}</b> from {d.wideUsed} sales.</span>}
                  {!d.ukLeads && d.ukPence != null && d.used > d.marketUsed && <span>UK sellers alone, <b>{gbp(d.ukPence)}</b> from {d.marketUsed} sale{d.marketUsed === 1 ? "" : "s"}.</span>}
                  </>}
                </Info></p>
                <b className="block">{gbp(marketPence)}</b>
              </div>
              <div className="price-r">
                {move && Math.abs(move.pct) >= 0.01 && <p><Pct value={move.pct} /> in 30 days <Info about="this move">The middle sale of the last 30 days was {money(move.is)}. In the 60 days before it was {money(move.was)}.</Info></p>}
                {one && <><p><b>{one.used}</b> {sharePayload.uk && "UK "}sales counted{d.bands.picked && " in 90 days"}</p><p>Any condition <b>{gbp(d.marketPence)}</b></p></>}
                {!one && <p><b>{d.used}</b> {d.ukLeads && "UK "}sale{d.used === 1 ? "" : "s"} counted{d.excludedCount > 0 && <>, <b>{d.excludedCount}</b> left out</>}{d.since && <>, all since {longDate(String(d.since).slice(0, 10))}</>}</p>}
                {!one && paid && <p>Most people paid <b>{money(paid.lo)} to {money(paid.hi)}</b></p>}
                {(lookedUp || one?.pence && d.bands.at) && <p>Looked up {longDate(String((one && d.bands.at) || lookedUp).slice(0, 10))}</p>}
              </div>
            </div>
          ) : (
            <p className="says">We couldn&rsquo;t find enough good sales in the last {days} days to put a price on {version ? `the ${version.toLowerCase()}` : "this one"}.</p>
          )}
          {about && <p className="caveat" data-tone="info">{about}</p>}
          {/* These are about the price for every condition together. */}
          {!(one && d.bands.picked) && d.caveats.map((c, i) => <p className="caveat" data-tone={c.tone} key={i}>{c.text}{c.more && <> <Info about="this">{c.more}</Info></>}</p>)}
          <SalesChart sales={d.sales} windowDays={days} any={!!one} />
        </section>

        <div className="cd-rest">
          {kinds.length > 0 && (
            <section className="kinds-w">
              <H2 about="these prices" info={<>
                {pricedCount(d.bands) > 0 && <span>{d.bands.picked ? `Condition is what UK sellers picked from eBay’s list, over 90 days, looked up ${longDate(String(d.bands.at).slice(0, 10))}, postage included. Each needs three sales to get a price. eBay has nothing for damaged.` : "Condition only counts sellers who stated one."}</span>}
                {d.graded.length > 0 && !d.subjectGrade && <span>Slabs are a different market, and none of them are in the price above.{d.ukLeads && !d.rawSide.uk && " Too few sold from the UK, so slab prices count overseas sellers too."}</span>}
                {d.subjectGrade && <span>What other grades sold for. They aren&rsquo;t in the price above.</span>}
              </>}>{d.graded.length > 0 ? "By condition and grade" : "By condition"}</H2>
              <div className="kinds">
                {kinds.map((k) => <div key={k.label}><span>{k.label}</span><b>{k.pence ? gbp(k.pence) : "–"}</b><span>{k.pence ? <>{k.n} sale{k.n === 1 ? "" : "s"}{k.last && <>, last {when(k.last)}</>}</> : k.why === "lone" ? "1 sale, no clear price" : k.why === "odd" ? "No clear price" : "Too few sales"}</span></div>)}
              </div>
            </section>
          )}

          <div className="counted">
            <section>
              <h2>The sales we counted</h2>
              {listedSales.length === 0 && <p className="body">None in the last {days} days.</p>}
              {listedSales.some(hasListing) && <AdNote />}
              {listedSales.map((x, i) => (
                <SaleLink className="ln" key={x.url || i} sale={x} customId={tag("sold-row")}><span className="when">{(x.endedAt && when(x.endedAt)) || "Sold"}</span><span className="title">{x.title}</span><b>{gbp(x.pence)}</b></SaleLink>
              ))}
              <p style={{ marginTop: 14 }}><a className="link" href={workings}>{d.sales.length > listedSales.length ? `See all ${d.sales.length}` : "See the workings"}, and what you&rsquo;d keep if you sold it</a></p>
            </section>
            {d.excludedCount > 0 && (
              <section>
                <h2>And the ones we didn&rsquo;t</h2>
                {d.exclusions.map((x) => <div className="ln" key={x.reason}><span>{x.reason}</span><b>{x.n}</b></div>)}
              </section>
            )}
          </div>

          <div className="counted even">
            <section>
              <H2 about="how sure we are" info={d.confidence.prose}>How sure are we? <em>{d.confidence.tier}</em></H2>
            </section>
            <section>
              <h2>Does it sell? <em>{d.liquidity.label}</em></h2>
              {!rateLine(d.liquidity).startsWith(d.liquidity.label) && <p className="body">{rateLine(d.liquidity)}.</p>}
            </section>
          </div>

          <GradingPanel d={d} days={days} />

          {d.listings.length > 0 && (
            <section>
              <H2 about="these listings" info={(d.suppressedListings > 0 || d.hiddenAuctions > 0 || d.listings.slice(0, 4).some((l) => l.auction)) && <>
                {/* Said rather than quietly dropped: a count that shrinks with no reason reads as having found less than we did. */}
                {d.suppressedListings > 0 && <span>We&rsquo;ve hidden {d.suppressedListings} cheaper {d.suppressedListings === 1 ? "listing" : "listings"}{d.listingFloorPence ? <> under {gbp(d.listingFloorPence)}</> : null}. That&rsquo;s too far below what this card sells for to be the same card. Fakes and wrong printings collect down there.</span>}
                {d.hiddenAuctions > 0 && <span>{d.hiddenAuctions === 1 ? "One auction isn’t" : `${d.hiddenAuctions} auctions aren’t`} here because the bids are still low.</span>}
                {d.listings.slice(0, 4).some((l) => l.auction) && <span>An auction&rsquo;s price is the bid when we last looked, up to two hours ago. It will probably end higher.</span>}
              </>}>Cheapest for sale now</H2>
              {d.suppressedListings > 0 && <p className="micro">{d.suppressedListings} hidden as too cheap to be this card</p>}
              <AdNote />
              {d.listings.slice(0, 4).map((l, i) => (
                <a key={l.url || i} className="ln" href={epnLink(l.url, { customId: tag("buy-row") })}
                   target="_blank" rel={relFor(l.url, "noopener noreferrer")}>
                  <span className="title">{l.title}</span>
                  {l.auction && <span className="tag">Auction{l.bids != null && `, ${l.bids} bid${l.bids === 1 ? "" : "s"}`}</span>}
                  {l.read && <span className="tag">Read description</span>}
                  {l.condition && <span className="when wide">{l.condition}</span>}
                  <b>{gbp(l.totalPence)}</b>
                </a>
              ))}
              <p style={{ marginTop: 14 }}><a className="link" href={searchUrl} target="_blank"
                 rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}>
                {d.listings.length === 1 ? "See it on eBay" : `See all ${d.listings.length} on eBay`}
              </a></p>
            </section>
          )}

          {/* Cardmarket's average is of the ordinary copy. */}
          {card.id && d.variant === "any" && <GuidePanel id={card.id} />}

          {/* The internal linking. Rendered from the manifest, so it costs no
              query: the prices live on the set page, one click away. */}
          {set && siblings.length > 0 && (
            <section>
              <h2>More from {set.name}</h2>
              <div className="pills">
                {siblings.map((c) => (
                  <a className="pill" key={c.q} href={`/card/${encodeURIComponent(c.q)}`}>
                    <b>{c.name}</b><span>{c.number}</span>
                  </a>
                ))}
              </div>
              <p style={{ margin: "14px 0 0" }}><a className="link" href={`/set/${set.slug}`}>See every card in {set.name}</a></p>
            </section>
          )}
          {pokemon.length > 0 && (
            <p className="body">{pokemon.map((s) => <a className="link next" key={s.slug} href={`/pokemon/${s.slug}`}>Every {s.name} card</a>)}</p>
          )}
          {articles.length > 0 && <p className="body">{articles.slice(0, 2).map((a) => <a className="link next" key={a.slug} href={a.path}>Read: {a.title}</a>)}</p>}
        </div>
      </div>
    </div></main>
  );
}

/** "~2 a week on eBay UK", or the honest version when there's nothing to rate. */
function rateLine(liq) {
  if (!liq || liq.band === "unknown") return "Not enough sales to say";
  const perWeek = liq.recentPerWeek;
  if (perWeek >= 1) return `About ${Math.round(perWeek)} a week on eBay UK`;
  if (perWeek > 0) return `About one every ${Math.round(7 / perWeek)} days`;
  return "Nothing recently";
}

/** The vendor's price against the cheapest thing you could buy instead. */
function onlineLine(askPence, cheapest) {
  if (!cheapest) return "Nothing is listed in the UK right now, so there's nothing to buy it against.";
  const diff = Math.abs(askPence - cheapest.totalPence);
  return askPence > cheapest.totalPence
    ? `You could buy it online for ${gbp(cheapest.totalPence)}, which is ${gbp(diff)} less than they're asking.`
    : `Cheapest online is ${gbp(cheapest.totalPence)}, so this is ${gbp(diff)} cheaper than buying it.`;
}
