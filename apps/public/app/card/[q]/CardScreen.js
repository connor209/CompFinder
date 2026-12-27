"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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
import { SOLD_WINDOWS, cardHref } from "@/lib/windows";
import { VARIANTS, variantQueryTerms } from "@/lib/variants";
import TrendChart from "../../TrendChart";
import { CardArt, Crumb, SearchProgress, gbp } from "../../ui";
import ShareButton from "../../ShareButton";
import KeepButtons from "../../KeepButtons";
import GuidePanel from "./GuidePanel";
import { MaggieSays, PageHead } from "../../Maggie";
import { money } from "@/lib/market/format";
import { mostPaid, receipt, soldMove } from "@/lib/receipt";

function when(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export default function CardScreen({ query, days, initial = null, set = null, siblings = [] }) {
  const router = useRouter();
  // The window comes from the URL, the same way a variant does: changing it is
  // a different search, not a filter over what we already hold, and the
  // workings link has to carry it or it would explain a different number.
  const setDays = (w) => router.replace(cardHref(query, w), { scroll: false });
  // `initial` is a cached price the server already read, so the first paint
  // (and the HTML a crawler gets) carries the answer rather than a spinner.
  const state = useCard(query, days, initial);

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
    return (
      <main>
        <Crumb label={query} />
        <div className="sheet narrow"><div className="screen">
          <SearchProgress stage={state.stage} days={days} />
          {/* The card is known a second in; the eBay search takes several
              more. Show what we already hold rather than a bar. */}
          {state.card?.id && (
            <>
              <h1 style={{ marginTop: 30 }}>{[state.card.name, state.card.number].filter(Boolean).join(" ")}</h1>
              <GuidePanel id={state.card.id} early />
            </>
          )}
        </div></div>
      </main>
    );
  }

  if (state.status === "choose") return <WhichOne query={query} candidates={state.candidates} fuzzy={state.fuzzy} />;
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
          <MaggieSays>{state.error}</MaggieSays>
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
    <Answer query={query} card={state.card} d={state.derived} set={set} siblings={siblings} pending={state.listingsPending}
            days={days} setDays={setDays} />
  );
}

/* -------------------------------------------------------------------------
   Screen 2 — which one?
------------------------------------------------------------------------- */
function WhichOne({ query, candidates, fuzzy }) {
  const router = useRouter();
  const number = candidates[0] && candidates[0].number;
  const count = candidates.length;
  const spelled = ["", "One", "Two", "Three", "Four", "Five", "Six"][count] || String(count);

  // The first two get the full treatment; the long tail is a compact row, so a
  // six-way collision doesn't become six identical squares to read through.
  const big = candidates.slice(0, 2);
  const rest = candidates.slice(2);
  // carryGrade: the visitor may have typed a grade into the search that led
  // here, and picking which printing they meant is not withdrawing that
  // question. The handoff saves the pick a second resolve, same as the
  // dropdown's does.
  const go = (c) => {
    rememberHandoff(c);
    router.push(`/card/${encodeURIComponent(carryGrade(query, queryForCard(c)))}`);
  };
  const name = candidates[0] ? candidates[0].name : query;

  return (
    <main>
      <Crumb label={query} />
      <PageHead title={`Which ${name}?`}>
          {fuzzy
            ? <>Nothing matched exactly. Tap the one that looks like your card.</>
            : !candidates.every((c) => c.number === number) ? <>There&rsquo;s more than one. Tap the one that matches your card.</>
            : <>{spelled} sets print a {number}. Tap the one that matches your card&rsquo;s set symbol.</>}
      </PageHead>
      <div className="sheet"><div className="screen">
        <div className="picks">
          {big.map((c, i) => (
            <button key={c.id} type="button" className="pick" data-best={i === 0} onClick={() => go(c)}>
              <CardArt src={c.image} alt={c.name} />
              <span className="meta">
                <span className="set">{c.set}</span>
                <span className="num">
                  {[c.number, c.rarity].filter(Boolean).join(" · ")}
                </span>
                {c.language && c.language !== "English"
                  ? <span className="num" style={{ fontWeight: 700 }}>{c.language} print</span>
                  : null}
              </span>
            </button>
          ))}
          {rest.map((c) => (
            <button key={c.id} type="button" className="pick compact" onClick={() => go(c)}>
              <CardArt src={c.image} alt={c.name} className="xs" />
              <span className="meta">
                <span className="set">{c.set}</span>
                <span className="num">
                  {[c.number, c.rarity, c.language !== "English" ? c.language : null]
                    .filter(Boolean).join(" · ")}
                </span>
              </span>
            </button>
          ))}
        </div>

        <p className="micro" style={{ margin: "18px 0 0" }}>
          Still stuck? Check the tiny number in the bottom corner of the card. That&rsquo;s the one we want.
        </p>
      </div></div>
    </main>
  );
}

/* -------------------------------------------------------------------------
   Screen 3 — the answer
------------------------------------------------------------------------- */
function Answer({ query, card, d, set = null, siblings = [], pending, days, setDays }) {
  const [ask, setAsk] = useState("");

  const askPence = useMemo(() => {
    const n = parseFloat(String(ask).replace(/[^0-9.]/g, ""));
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
  }, [ask]);

  const verdict = useMemo(
    () => (askPence
      ? assessAsk({ askPence, comps: d.usedComps, marketPence: d.marketPence, liquidity: d.liquidity })
      : null),
    [askPence, d]
  );

  const cheapest = d.cheapest;
  const workings = cardHref(query, days, "/workings");
  // Every outbound eBay link reports which card it was on, not just which
  // module — the EPN dashboard is the only per-page traffic signal this site
  // has, and "which sets earn" is what decides what gets published next.
  const tag = (slot) => cardCustomId(slot, card);
  // What the shareable PNG is drawn from. Sold figures only — see
  // lib/share-card.js for why "buy it today for" is deliberately absent from
  // an image that will still be legible in a thread six months from now.
  const sharePayload = {
    query,
    card: { name: card.name, set: card.set, number: card.number, image: card.image },
    marketPence: d.marketPence,
    used: d.used,
    windowDays: days,
    lastSale: d.sales && d.sales[0]
      ? { pence: d.sales[0].pence, endedAt: d.sales[0].endedAt }
      : null
  };
  const searchUrl = ebaySearchUrl(card.q || query, { sold: false, customId: tag("buy-see-all") });

  const move = days >= 90 ? soldMove(d.sales) : null;
  const name = [card.name, card.number].filter(Boolean).join(" ");

  return (
    <main className="cardpage">
      <Crumb label="Look up another card" scope={`UK, ${days} days`} />
      <header className="cardhead">
        <CardArt src={card.image} alt={card.name} className="lg" />
        <div>
          <h1>{card.name}</h1>
          <p>
            {set ? <a href={`/set/${set.slug}`}>{set.name}</a> : card.set}
            {card.number ? <>{set || card.set ? <br /> : null}{card.number}</> : null}
            {card.rarity ? <>, {card.rarity}</> : null}
          </p>
        </div>
      </header>

      <div className="sheet"><div className="screen cardcols">
        <div>
          <MaggieSays>{maggieLine(d, days)}</MaggieSays>

          {d.marketPence != null && <div className="price">
            <span className="eyebrow">{d.subjectGrade ? "This slab usually sells for" : "Usually sells for"}</span>
            <span className="figure">{gbp(d.marketPence)}</span>
            <p>From {d.used} sale{d.used === 1 ? "" : "s"} in the last {days} days</p>
            {d.restPence != null && d.marketUsed > 0 && (
              <p className="rest">UK {gbp(d.ukPence)}, rest of the market {gbp(d.restPence)}{premiumLine(d.ukPence, d.restPence)}</p>
            )}
          </div>}

          {cheapest && cheapest.url ? (
            <a className="cta" href={epnLink(cheapest.url, { customId: tag("buy-hero") })}
               target="_blank" rel={relFor(cheapest.url, "noopener noreferrer")}>
              Buy one today for {gbp(cheapest.totalPence)}
            </a>
          ) : pending ? (
            // The sold figure is on screen within a second; what's listed right
            // now takes longer, and saying so beats holding the answer back.
            <span className="cta" data-pending="true">Checking what&rsquo;s for sale right now&hellip;</span>
          ) : (
            // Nothing to buy is a real state: the useful next move is a
            // standing eBay search rather than a dead button.
            <a className="cta" href={searchUrl} target="_blank"
               rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}>
              None for sale. Watch for one on eBay
            </a>
          )}
          <p className="disclosure">
            {cheapest && <>The cheapest of {d.listings.length} UK listing{d.listings.length === 1 ? "" : "s"},{" "}
              {cheapest.postagePence ? <>with {gbp(cheapest.postagePence)} postage in the price</> : "with free postage"}. </>}
            Affiliate link: we get a small cut if you buy. It never changes the price or which listing we show first.
          </p>
          <KeepButtons card={{ ...card, q: card.q || query }} />

          {d.caveats.length > 0 && (
            <div className="caveats">
              {d.caveats.map((c, i) => <p className="caveat" data-tone={c.tone} key={i}>{c.text}</p>)}
            </div>
          )}

          <Receipt d={d} move={move} days={days} workings={workings}>
            <ShareButton
              payload={sharePayload}
              filename={`lastcomp-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "card"}.png`}
            />
          </Receipt>
        </div>

        <div>
          {d.sales.length >= 2 && (
            <section className="panel">
              <h2>The last {days} days</h2>
              <TrendChart
                sales={d.sales.filter((s) => s.t).map((s) => ({ t: s.t, v: s.pence }))}
                medianPence={d.marketPence}
                windowDays={days}
              />
            </section>
          )}

          <div className="pair panel">
            <div className="tile tint4">
              <span className="eyebrow">How sure are we?</span>
              <span className="big">{d.confidence.tier}</span>
              <p>{d.confidence.prose}</p>
            </div>
            <div className="tile tint3">
              <span className="eyebrow">Does it sell?</span>
              <span className="big">{d.liquidity.label}</span>
              {!rateLine(d.liquidity).startsWith(d.liquidity.label) && <p>{rateLine(d.liquidity)}</p>}
            </div>
          </div>

          <section className="panel">
            <h2>Being offered one?</h2>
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
            <p className="body" style={{ marginTop: 12 }}>
              {askPence
                ? <>{onlineLine(askPence, cheapest)} {verdict ? verdict.notes[0] : null}</>
                : <>Type what they&rsquo;re asking and we&rsquo;ll tell you how it compares.</>}
            </p>
          </section>

          {d.bands && (
            <section className="panel">
              <h2>Condition matters on this one</h2>
              <div className="bands">
                <div className="tile tint2">
                  <span className="eyebrow">Near mint</span>
                  <span className="figure sm">{gbp(d.bands.nmPence)}</span>
                  <span className="bandn">{d.bands.nmCount} sale{d.bands.nmCount === 1 ? "" : "s"}</span>
                </div>
                <div className="tile tint1">
                  <span className="eyebrow">Played</span>
                  <span className="figure sm">{gbp(d.bands.playedPence)}</span>
                  <span className="bandn">{d.bands.playedCount} sale{d.bands.playedCount === 1 ? "" : "s"}</span>
                </div>
              </div>
              <p className="micro">
                Only sellers who stated a condition. On this card that is a{" "}
                {Math.round((d.bands.nmPence / d.bands.playedPence - 1) * 100)}% difference,
                so which one you are holding matters more than the headline.
              </p>
            </section>
          )}

          {/* variantsPresent returns a COUNT MAP, not a list. Reading .length
              off it silently hid this control on the first attempt. */}
          {Object.keys(d.variantsHere).length > 0 && (
            <section className="panel">
              <h2>Which printing is yours?</h2>
              <div className="pills" style={{ marginTop: 14 }}>
                {VARIANTS.filter((v) => v.key === "any" || d.variantsHere[v.key]).map((v) => {
                  // A variant is just a different search, so it gets its own URL
                  // rather than being a control that mutates this one.
                  const target = [card.name, card.number, card.set, ...variantQueryTerms(v.key)]
                    .filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
                  const on = (card.q || "") === target;
                  return (
                    <a key={v.key} className="pill" data-on={on}
                       href={`/card/${encodeURIComponent(target)}`}>
                      <b>{v.label}</b>
                      {d.variantsHere[v.key] ? <span>{d.variantsHere[v.key]}</span> : null}
                    </a>
                  );
                })}
              </div>
            </section>
          )}

          {d.graded.length > 0 && (
            <section className="panel">
              <h2>If yours were graded</h2>
              <div className="rows">
                {d.graded.slice(0, 6).map((g) => (
                  <div className="row three" key={g.key}>
                    <span>{g.label}</span>
                    <span className="rowprice">{gbp(g.medianPence)}</span>
                    <span className="n">{g.count} sale{g.count === 1 ? "" : "s"}</span>
                  </div>
                ))}
              </div>
              <p className="micro">Slabs are a different market, and none of these are in the price above.</p>
            </section>
          )}

          {card.id && <GuidePanel id={card.id} />}

          {d.listings.length > 0 && (
            <section className="panel">
              <h2>Cheapest for sale now</h2>
              {/* Said out loud rather than quietly dropped: a count that shrinks
                  with no explanation reads as having found less than we did. */}
              {d.suppressedListings > 0 && (
                <p className="body" style={{ marginTop: 8 }}>
                  We&rsquo;ve hidden {d.suppressedListings} cheaper {d.suppressedListings === 1 ? "listing" : "listings"}
                  {d.listingFloorPence ? <> under {gbp(d.listingFloorPence)}</> : null}. That is too far below what this
                  card sells for to be the same card. Fakes and wrong printings collect at the bottom of the list.
                </p>
              )}
              <div className="rows">
                {d.listings.slice(0, 4).map((l, i) => (
                  <a key={l.url || i} className="row" href={epnLink(l.url, { customId: tag("buy-row") })}
                     target="_blank" rel={relFor(l.url, "noopener noreferrer")}>
                    <span className="title">{l.title}</span>
                    <span className="rowprice">{gbp(l.totalPence)}</span>
                    {l.condition && <span className="note">{l.condition}</span>}
                  </a>
                ))}
              </div>
              <a className="link" href={searchUrl} target="_blank"
                 rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}>
                {d.listings.length === 1 ? "See it on eBay" : `See all ${d.listings.length} on eBay`}
              </a>
            </section>
          )}

          <section className="panel">
            <h2>How far back to look</h2>
            <div className="pills" style={{ marginTop: 14 }}>
              {SOLD_WINDOWS.map((w) => (
                <button key={w} type="button" className="pill" data-on={w === days}
                        onClick={() => setDays(w)}>
                  <b>Last {w} days</b>
                </button>
              ))}
            </div>
            <p className="micro" style={{ marginTop: 10 }}>
              Ninety days finds more sales. Thirty is more current on a card that&rsquo;s moving.
            </p>
          </section>

          {/* The internal linking. Rendered from the manifest, so it costs no
              query: the prices live on the set page, one click away. */}
          {set && siblings.length > 0 && (
            <section className="panel">
              <h2>More from {set.name}</h2>
              <div className="siblings">
                {siblings.map((c) => (
                  <a className="pill" key={c.q} href={`/card/${encodeURIComponent(c.q)}`}>
                    <b>{c.name}</b><span>{c.number}</span>
                  </a>
                ))}
              </div>
              <p style={{ margin: "14px 0 0" }}><a className="link" href={`/set/${set.slug}`}>See all {set.total} by value</a></p>
            </section>
          )}
        </div>
      </div></div>
    </main>
  );
}

/** What Maggie says about this card. Every figure is counted off the sales. */
function maggieLine(d, days) {
  if (d.marketPence == null) return `I couldn't find enough good sales in the last ${days} days to put a price on this one.`;
  const paid = mostPaid(d.sales);
  if (paid) return `Most people paid between ${money(paid.lo)} and ${money(paid.hi)}.`;
  if (d.used <= 1) return "Only one good sale lately, so treat this as a rough idea.";
  return `Only ${d.used} good sales lately, so treat this as a rough idea.`;
}

const ZIG = `M0 0H350L${Array.from({ length: 35 }, (_, i) => `${345 - i * 10} 12L${340 - i * 10} 0`).join("L")}Z`;

/** The till receipt: how the price was reached, on one bit of paper. */
function Receipt({ d, move, days, workings, children }) {
  if (d.marketPence == null || !d.sales.length) {
    return d.excludedCount > 0 ? <p style={{ marginTop: 20 }}><a className="link" href={workings}>See the {d.excludedCount} sale{d.excludedCount === 1 ? "" : "s"} we left out</a></p> : null;
  }
  const r = receipt(d);
  return (
    <section className="slip">
      <div className="paper">
        <h2>Your receipt</h2>
        <p className="how">How we got to {gbp(d.marketPence)}</p>
        {r.listed.map((x, i) => (
          <div className="r" key={x.url || i}><span>{x.endedAt && when(x.endedAt) ? `Sold ${when(x.endedAt)}` : "Sold"}</span><span>{gbp(x.pence)}</span></div>
        ))}
        {r.more && <div className="r"><span>{r.more.n} more sale{r.more.n === 1 ? "" : "s"}</span><span>{r.more.lo === r.more.hi ? money(r.more.lo) : `${money(r.more.lo)} to ${money(r.more.hi)}`}</span></div>}
        {d.excludedCount > 0 && (
          <>
            <hr />
            {r.leftOut.map((x) => <div className="r" key={x.reason}><span>Left out: {x.reason}</span><span>{x.n}</span></div>)}
            {r.leftOutOther > 0 && <div className="r"><span>Left out: other reasons</span><span>{r.leftOutOther}</span></div>}
          </>
        )}
        <hr />
        <div className="r tot"><span>Typical price</span><span>{gbp(d.marketPence)}</span></div>
        {move && Math.abs(move.pct) >= 0.01 && (
          <div className="r"><span>{move.pct > 0 ? "Up" : "Down"} {Math.abs(Math.round(move.pct * 100))}% lately, to {money(move.is)}</span><span>was {money(move.was)}</span></div>
        )}
      </div>
      <svg className="zig" viewBox="0 0 350 12" preserveAspectRatio="none" aria-hidden="true"><path d={ZIG} fill="#fff" /></svg>
      <div className="slipfoot">
        <a className="link" href={workings}>See every sale</a>
        {children}
      </div>
    </section>
  );
}

/** UK against the rest, when the gap is big enough to be worth a sentence. */
function premiumLine(ukPence, restPence) {
  if (!ukPence || !restPence) return null;
  const diff = ukPence / restPence - 1;
  if (Math.abs(diff) < 0.05) return ". About the same.";
  return `. The UK is ${Math.abs(Math.round(diff * 100))}% ${diff > 0 ? "higher" : "lower"}.`;
}

/** "~2 a week in the UK", or the honest version when there's nothing to rate. */
function rateLine(liq) {
  if (!liq || liq.band === "unknown") return "Not enough sales to say";
  const perWeek = liq.recentPerWeek;
  if (perWeek >= 1) return `About ${Math.round(perWeek)} a week in the UK`;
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
