"use client";
import { useState } from "react";
import { money } from "@/lib/market/format";
import { worthItem } from "@/lib/studio/post";
import { VERSIONS, versionOf } from "@/lib/studio/versions";

const read = (v) => { const n = Math.round(parseFloat(v.replace(/[^0-9.]/g, "")) * 100); return n > 0 ? n : null; };
/** Pounds, holding what is typed so "12." can become "12.50". */
function Pounds({ value, onChange, label, hint }) {
  const [typed, setTyped] = useState("");
  const shown = read(typed) === (value || null) ? typed : value ? (value / 100).toFixed(2) : "";
  return <label className="askbox sm">£<input inputMode="decimal" aria-label={label} placeholder={hint ? (hint / 100).toFixed(2) : ""} value={shown} onChange={(e) => { setTyped(e.target.value); onChange(read(e.target.value)); }} /></label>;
}

/** Which copy it is, how many, and one price or a range. What eBay says is the grey figure; typing over it makes it ours. */
export function WorthRow({ x, busy, edit }) {
  const range = x.show !== "one", w = worthItem(x), thin = range && x.sold && x.saleLow === null && !w.own;
  // Another copy is another price, so everything known about the last one goes.
  const pick = (version) => edit({ version, looked: null, sold: null, sales: null, at: null, saleLow: undefined, saleHigh: undefined, mine: null, myLow: null, myHigh: null });
  return (
    <div className="worthrow">
      {x.kind === "card" && <select aria-label={`Which version of ${x.name}`} value={versionOf(x)} disabled={busy} onChange={(e) => pick(e.target.value)}>{Object.entries(VERSIONS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>}
      <label className="howmany">How many<input type="number" min="1" max="999" inputMode="numeric" value={x.qty ?? 1} onChange={(e) => edit({ qty: e.target.value === "" ? "" : Math.max(1, Math.min(999, parseInt(e.target.value, 10) || 1)) })} /></label>
      <span className="seg" role="group" aria-label={`How to show the price of ${x.name}`}>
        <button type="button" aria-pressed={range} onClick={() => edit({ show: "range" })}>Range</button>
        <button type="button" aria-pressed={!range} onClick={() => edit({ show: "one" })}>One price</button>
      </span>
      {range ? <span className="ends"><Pounds label={`Lowest for ${x.name}`} value={x.myLow} hint={x.saleLow} onChange={(myLow) => edit({ myLow })} /> to <Pounds label={`Highest for ${x.name}`} value={x.myHigh} hint={x.saleHigh} onChange={(myHigh) => edit({ myHigh })} /></span>
        : <Pounds label={`Price for ${x.name}`} value={x.mine} hint={x.sold} onChange={(mine) => edit({ mine })} />}
      {w.own && x.sold && <button type="button" className="link" onClick={() => edit({ mine: null, myLow: null, myHigh: null })}>Use eBay&rsquo;s</button>}
      {thin && <span className="micro">Too few sales for a range, so it shows {money(x.sold)}.</span>}
      {!x.sold && !w.own && (x.kind !== "card" || x.lang !== "en" || x.looked) && <span className="micro">{x.looked ? "Too few UK sales" : "We only look up English cards"}. Type your own.{versionOf(x) === "plain" && x.pence > 0 && ` Cardmarket’s average is ${money(x.pence)}.`}</span>}
    </div>
  );
}

/** What goes for the whole pile. */
export function Lot({ post, change }) {
  const all = (show) => change((p) => ({ items: p.items.map((x) => ({ ...x, show })) }));
  return (
    <div className="lotform">
      <div className="keep"><button type="button" className="link" onClick={() => all("range")}>Show every card as a range</button><button type="button" className="link" onClick={() => all("one")}>Show every card as one price</button></div>
      <div className="worthrow">
        <label className="howmany">Other cards, not listed<input type="number" min="0" max="99999" inputMode="numeric" placeholder="300" value={post.rest || ""} onChange={(e) => change({ rest: Math.min(99999, parseInt(e.target.value, 10) || 0) || null })} /></label>
        {post.rest > 0 && <span className="ends">worth in all <Pounds label="What the other cards are worth in all" value={post.restPence} onChange={(restPence) => change({ restPence })} /> <span className="micro">{post.restPence ? "In the total." : "Left blank, it says they aren’t counted."}</span></span>}
      </div>
      <div className="checks"><label><input type="checkbox" checked={post.buying !== false} onChange={(e) => change({ buying: e.target.checked })} />Say we buy cards too</label></div>
    </div>
  );
}
