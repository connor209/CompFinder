"use client";

import { useEffect, useMemo, useState } from "react";
import { EXAMPLE_FEE, MIN_SALES, companiesIn, costWords, forgetCosts, gradingAnswer, parseCost, readCosts, saveCosts } from "@/lib/grading";
import { feeWords } from "@/lib/verdict";
import { longDate, money } from "@/lib/market/format";

const text = (pence) => (pence == null ? "" : pence % 100 ? (pence / 100).toFixed(2) : String(pence / 100));
const START = { fee: text(EXAMPLE_FEE.pence), post: "" };

/**
 * Raw now, or graded first? From the sales this page is already holding: it
 * makes no request of its own. Never shown for a card asked about as a slab.
 */
export default function GradingPanel({ d, days }) {
  const [typed, setTyped] = useState(START);
  const [picked, setPicked] = useState(null);
  // After the first paint, so the server's page and the browser's agree.
  useEffect(() => {
    const saved = readCosts();
    if (saved) setTyped({ fee: text(saved.feePence), post: text(saved.postPence) });
  }, []);

  const companies = useMemo(() => companiesIn(d.graded), [d.graded]);
  const priced = companies.filter((c) => c.enough);
  const company = priced.some((c) => c.company === picked) ? picked : companies[0]?.company;
  const cost = { feePence: parseCost(typed.fee), postPence: parseCost(typed.post) };

  if (d.subjectGrade || (!d.graded.length && !d.used)) return null;

  const set = (key) => (e) => {
    const next = { ...typed, [key]: e.target.value.replace(/[^0-9.]/g, "") };
    setTyped(next);
    saveCosts({ feePence: parseCost(next.fee), postPence: parseCost(next.post) });
  };
  const reset = () => { setTyped(START); forgetCosts(); };
  const a = gradingAnswer({ raw: d.rawSide, tiers: d.graded, company, ...cost });
  const example = cost.feePence === EXAMPLE_FEE.pence;
  const changed = typed.fee !== START.fee || typed.post !== START.post;

  return (
    <section className="grading">
      <h2>Is it worth grading?</h2>
      {priced.length > 1 && (
        <span className="seg" role="group" aria-label="Grading company">
          {priced.map((c) => <button key={c.company} type="button" aria-pressed={c.company === company} onClick={() => setPicked(c.company)}>{c.company}</button>)}
        </span>
      )}
      <p className="body" aria-live="polite"><b>{a.headline}</b> {a.detail}{a.rows.length > 0 && <> That&rsquo;s against selling it raw now, {costWords(cost)}.</>}</p>

      {a.rows.length > 0 && (
        <>
          <div className="gradingrows">
            <div className="ln"><span>{d.rawSide.nm ? "Raw, near mint" : "Raw"}</span><span className="when wide">{money(d.rawSide.pence)}, {d.rawSide.count} sales</span></div>
            {a.rows.map((r) => (
              <div className="ln" key={r.key}>
                <span>{r.label}</span>
                <span className="when wide">{money(r.pence)}, {r.count} sales</span>
                <b className="pct" data-tone={r.diff > 0 ? "up" : "down"}>{money(Math.abs(r.diff))} {r.diff > 0 ? "better off" : "worse off"}</b>
              </div>
            ))}
          </div>
          {a.thin.length > 0 && <p className="micro">Fewer than {MIN_SALES} sales, so no figure: {a.thin.map((t) => `${t.label} (${t.count})`).join(", ")}.</p>}

          {a.odd.length > 0 && <p className="micro">Left out: {a.odd.map((t) => `${t.label} (${t.count} sales at ${money(t.medianPence)})`).join(", ")}. The prices don&rsquo;t fall in line with the grades around {a.odd.length > 1 ? "them" : "it"}, so they&rsquo;re a few odd sales.</p>}
          {d.ukLeads && !d.rawSide.uk && <p className="micro">Too few slabs sold from the UK, so both sides here count overseas sellers. That&rsquo;s why the raw price isn&rsquo;t the one at the top.</p>}
          {!d.rawSide.nm && <p className="micro">The raw price covers copies in every condition. One good enough to grade would usually sell for more than that raw, so the real gap is smaller.</p>}

          <div className="costs">
            <label>Grading, per card
              <span className="askbox sm">£<input value={typed.fee} onChange={set("fee")} inputMode="decimal" placeholder="?" aria-label="What grading costs you per card, in pounds" /></span>
            </label>
            <label>Postage there and back, insured
              <span className="askbox sm">£<input value={typed.post} onChange={set("post")} inputMode="decimal" placeholder="?" aria-label="Postage and insurance there and back, in pounds" /></span>
            </label>
            {changed && <button type="button" className="link quiet" onClick={reset}>Start again</button>}
          </div>
          <p className="micro">
            {example && <>£{text(EXAMPLE_FEE.pence)} is only an example: it&rsquo;s {EXAMPLE_FEE.who}&rsquo;s {EXAMPLE_FEE.service} price on {longDate(EXAMPLE_FEE.asOf)}. {company !== EXAMPLE_FEE.who && <>{company} charges its own price, so put that in. </>}</>}
            Each grade is the middle price of the {days} days of sales on this page, less a business seller&rsquo;s eBay fees of {feeWords()}. Private
            sellers don&rsquo;t pay those. We can&rsquo;t tell you what grade a card would get, and this isn&rsquo;t advice.
          </p>
        </>
      )}
    </section>
  );
}
