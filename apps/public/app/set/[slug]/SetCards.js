"use client";
import { useMemo, useState } from "react";
import { CardArt } from "../../ui";
import { gbp } from "@/lib/money";
import { cardPath } from "@/lib/market/format";
import { rangeOf } from "@/lib/printings";
import { byNumber } from "@/lib/set-cards";

const ORDERS = [["value", "Most expensive"], ["number", "Card number"]];
const KIND = { sold: (f) => `${f.used} ${f.used === 1 ? "sale" : "sales"}`, range: () => "rough guide", guide: () => "European average" };
const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Every card in the set. All of it is in the page's HTML; this only orders and finds. */
export default function SetCards({ cards }) {
  const [order, setOrder] = useState("value"), [text, setText] = useState("");
  const shown = useMemo(() => {
    const words = plain(text).split(/\s+/).filter(Boolean);
    const list = cards.filter((c) => { const s = plain(`${c.name} ${c.number} ${c.rarity}`); return words.every((w) => s.includes(w)); });
    return list.sort(order === "number" ? byNumber : (a, b) => b.fig.pence - a.fig.pence || byNumber(a, b));
  }, [cards, order, text]);
  return (
    <>
      <div className="setbar">
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, number or rarity" aria-label="Find a card in this set" />
        <span className="seg">{ORDERS.map(([k, l]) => <button key={k} type="button" aria-pressed={order === k} onClick={() => setOrder(k)}>{l}</button>)}</span>
        <span className="micro" role="status">{shown.length === cards.length ? `${cards.length} cards` : `${shown.length} of ${cards.length} cards`}</span>
      </div>
      {!shown.length && <p className="says">No card here matches that.</p>}
      <div className="gallery every">
        {shown.map((c) => (
          // Most of these have no page for Google, so it isn't sent to them.
          <a className="shelf" href={cardPath(c.q)} rel={c.page ? undefined : "nofollow"} key={c.id || c.q}>
            <span className="stand"><CardArt src={c.image} alt={c.name} /></span>
            <b className="amount" data-guide={c.fig.kind !== "sold" || undefined}>{c.fig.kind === "none" ? "No price yet" : c.fig.kind === "range" ? rangeOf(c.fig) : gbp(c.fig.pence)}</b>
            <b>{c.name}</b>
            <span>{[c.number, c.rarity].filter(Boolean).join(", ")}</span>
            {KIND[c.fig.kind] && <span>{KIND[c.fig.kind](c.fig)}</span>}
            {c.others.map((v) => <span key={v.label}>{v.label} {gbp(v.pence)}</span>)}
          </a>
        ))}
      </div>
    </>
  );
}
