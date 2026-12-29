"use client";
import { useEffect, useState } from "react";
import { gbp } from "@/lib/money";
import { longDate } from "@/lib/market/format";
import { rangeOf } from "@/lib/printings";

/**
 * The same card as a reverse holo or a ball pattern, off prices we already keep.
 * `headline` is this page's own price when it is for the ordinary copy, so the
 * ordinary line here can't say something different.
 */
export default function VersionsPanel({ id, headline }) {
  const [card, setCard] = useState(null);
  useEffect(() => {
    let alive = true;
    setCard(null);
    fetch(`/api/versions?id=${id}`).then((r) => r.json()).then((r) => alive && setCard(r.ok ? r.card : null)).catch(() => {});
    return () => { alive = false; };
  }, [id]);
  if (!card) return null;
  const all = card.versions.map((v) => (v.printing === "plain" && headline ? { printing: v.printing, label: v.label, ...headline } : v));
  const shown = all.filter((v) => v.pence || v.low);
  // One line that repeats the price at the top says nothing.
  if (!shown.some((v) => v.printing !== "plain" || !headline)) return null;
  return (
    <section className="versions">
      <h2>{all.length > 1 ? "Each version of this card" : "What we have on this card"}</h2>
      {all.map((v) => (
        <div className="ln" key={v.printing}>
          <span className="title">{v.label}</span>
          <span className="when wide">{v.pence ? `${v.used} ${v.all ? "" : "UK "}sales` : v.low ? "a guide" : "too few sales"}</span>
          <b>{v.pence ? gbp(v.pence) : v.low ? rangeOf(v) : "–"}</b>
        </div>
      ))}
      <p className="micro" style={{ marginTop: 10 }}>
        What they sold for on eBay UK, postage included{card.to ? `, looked up by ${longDate(card.to)}` : ""}.
        {shown.some((v) => v.low) && <> A guide isn&rsquo;t this card&rsquo;s own price. It&rsquo;s what &ldquo;pick your card&rdquo; listings usually charge for that kind of card in this set.</>}
      </p>
    </section>
  );
}
