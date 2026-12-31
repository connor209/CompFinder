"use client";
import { useEffect, useState } from "react";
import { Info } from "../../Info";
import VersionIcon from "../../VersionIcon";
import { gbp } from "@/lib/money";
import { longDate } from "@/lib/market/format";
import { rangeOf } from "@/lib/printings";
import { VARIANTS, withVariant } from "@/lib/variants";
import { cardHref } from "@/lib/windows";

/**
 * Which version is yours: the ordinary copy, a reverse holo or a ball pattern,
 * at the top of the card, each with what it sells for where we already know.
 *
 * `q` is the card's own address and `on` the version this page is about.
 * `headline` is this page's own price when it is for one of them, so the line
 * here can't say something different. `seen` counts what this card's sales call
 * themselves, for the versions we keep no prices of (1st Edition, cosmos holo).
 */
export default function VersionsPanel({ id, q, on, days = null, condition = null, headline = null, seen = {} }) {
  const [card, setCard] = useState(null);
  useEffect(() => {
    let alive = true;
    setCard(null);
    fetch(`/api/versions?id=${id}`).then((r) => r.json()).then((r) => alive && setCard(r.ok ? r.card : null)).catch(() => {});
    return () => { alive = false; };
  }, [id]);
  const key = (v) => (v.printing === "plain" ? "any" : v.printing);
  const kept = (card?.versions || []).map((v) => ({ ...v, key: key(v) })), has = new Set(kept.map((v) => v.key));
  const others = VARIANTS.filter((v) => v.key !== "any" && !has.has(v.key) && (v.key === on || (!/ball$/.test(v.key) && v.key !== "reverse" && seen[v.key] >= 2))).map((v) => ({ key: v.key, label: v.label }));
  const all = [...(has.has("any") ? [] : [{ key: "any", label: "Standard" }]), ...kept, ...others].map((v) => (v.key === on && headline ? { key: v.key, label: v.label, ...headline } : v));
  if (all.length < 2) return null;
  const guide = all.some((v) => v.low), dated = kept.some((v) => v.pence);
  return (
    <nav className="cd-vers" aria-label="Which version is yours?">
      <p>Which version is yours? <Info about="these prices">
        <span>Each version has its own page and its own price. {dated ? `Prices here are what they sold for on eBay UK, postage included${card.to ? `, looked up by ${longDate(card.to)}` : ""}.` : "Tap one to look its price up."}</span>
        {guide && <span>A guide isn&rsquo;t this card&rsquo;s own price. It&rsquo;s what &ldquo;pick your card&rdquo; listings usually charge for that kind of card in this set, or in its era if this one has too few.</span>}
      </Info></p>
      <div>
        {all.map((v) => (
          // Never one for Google: the ordinary copy's page is.
          <a key={v.key} href={cardHref(withVariant(q, v.key), days, "", condition)} rel="nofollow" aria-current={v.key === on ? "page" : undefined}>
            <VersionIcon kind={v.key} />
            <span className="vname"><b>{v.label}</b>
            {v.pence ? <span>{gbp(v.pence)}</span> : v.low ? <span>{rangeOf(v)}, a guide</span> : null}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}
