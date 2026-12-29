"use client";

import CompFinderPricing from "@compfinder/core/pricing.js";
import { DEFAULT_POSTAGE_PENCE, feeWords, netPence, privateNetPence } from "@/lib/verdict";
import { useCard } from "@/lib/use-card";
import { cardHref } from "@/lib/windows";
import { noteFor } from "@/lib/sale-note";
import { Crumb, gbp } from "../../../ui";
import { AdNote, Note, PageHead } from "../../../Brand";
import SaleLink, { hasListing } from "../../../SaleLink";
import { cardCustomId } from "@/lib/epn-tag";

const COUNT_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const spell = (n) => COUNT_WORDS[n] || String(n);

function when(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/**
 * Screen 4 — the workings.
 *
 * Every sale counted, every sale thrown out and why, and what you'd actually
 * keep if you sold it. This is the screen the search page's third promise
 * refers to, and the one thing a price-guide site won't show you.
 *
 * It runs off the same hook as the answer, so the two can't disagree about
 * how many sales there were — a workings screen that doesn't reconcile with
 * the number it explains is worse than no workings screen.
 */
export default function Workings({ query, days }) {
  // Same hook, same window as the answer screen — see lib/windows.js.
  const state = useCard(query, days);
  const backToCard = cardHref(query, days);

  if (state.status !== "ready") {
    return (
      <main>
        <Crumb back={backToCard} label={query} />
        <div className="sheet narrow"><div className="screen">
          <Note>
            {state.status === "error"
              ? state.error
              : <><span className="spinner" /> &nbsp;Adding it up…</>}
          </Note>
          {/* Same failures as the answer screen, so the same way out of them. */}
          {state.status === "error" && (
            <p className="keep" style={{ marginTop: 22 }}>
              <button type="button" className="btn" onClick={state.retry}>Try again</button>
            </p>
          )}
        </div></div>
      </main>
    );
  }

  const { card, derived: d } = state;
  const counted = d.sales;
  const label = [card.name, card.number].filter(Boolean).join(" ");

  // What a seller keeps, and a caption built from the very same constants. On a
  // screen called "the workings", a caption that doesn't reproduce the figure
  // above it is the worst bug available.
  const postage = DEFAULT_POSTAGE_PENCE;
  const base = d.marketPence;
  const keeps = (p) => (p > 0 ? gbp(p) : "Nothing");

  return (
    <main>
      <Crumb back={backToCard} label={label} />
      <PageHead title="Every sale we counted">
          {spell(counted.length)} eBay UK sale{counted.length === 1 ? "" : "s"} in the last {days} days,
          {d.ukLeads ? " all from UK sellers," : ""} newest first. The last comp is the one at the top.
      </PageHead>
      <div className="sheet narrow"><div className="screen">

        {counted.some(hasListing) && <AdNote style={{ marginTop: 0 }}>Tap a sale to see it on eBay.</AdNote>}
        {counted.length > 0 ? (
          <div className="rows" style={{ marginTop: 0 }}>
            {counted.map((s, i) => (
              <SaleLink className="row" key={s.url || i} sale={s} customId={cardCustomId("workings-row", card)}>
                <span className="rowprice">{gbp(s.pence)}</span>
                <span className="when">{when(s.endedAt)}</span>
                <span className="note">{noteFor(s)}</span>
              </SaleLink>
            ))}
          </div>
        ) : (
          <p className="body">
            Nothing survived the filters, so there is no price to explain.
          </p>
        )}

        {d.exclusions.length > 0 && (
          <>
            <h3 className="sub-h">And what we threw out</h3>
            <p className="body" style={{ marginTop: 8 }}>
              {spell(d.excludedCount)} more sale{d.excludedCount === 1 ? "" : "s"} came up in the search
              but didn&rsquo;t count towards the price.
            </p>
            <div className="rows">
              {d.exclusions.map((x) => (
                <div className="row" key={x.reason}>
                  <span>{x.reason}</span>
                  <span className="n">{x.n} sale{x.n === 1 ? "" : "s"}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {base != null && (
          <section className="panel">
            <h2>If you sold it yourself</h2>
            <b className="block md">{keeps(privateNetPence(base, postage))}</b>
            <p className="body">in your pocket if you&rsquo;re selling your own cards, after postage</p>
            <div className="ln"><span>If you sell as a business</span><b>{keeps(netPence(base, postage))}</b></div>
            <p className="micro" style={{ marginTop: 10 }}>
              Out of the {gbp(base)} the buyer pays, with {gbp(postage)} spent on postage. eBay charges private sellers no fee, but the
              price a buyer sees has a Buyer Protection fee in it, and that goes to eBay. A business pays {feeWords()}, VAT included.
            </p>
          </section>
        )}

        <p className="micro basis">
          Data from eBay UK completed listings. We are not affiliated with
          Nintendo, Creatures or The Pok&eacute;mon Company.
        </p>
      </div></div>
    </main>
  );
}
