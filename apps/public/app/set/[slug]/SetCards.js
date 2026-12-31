"use client";
import { useEffect, useMemo, useState } from "react";
import { CardArt } from "../../ui";
import VersionIcon from "../../VersionIcon";
import { gbp } from "@/lib/money";
import { cardPath } from "@/lib/market/format";
import { rangeOf } from "@/lib/printings";
import { withVariant } from "@/lib/variants";
import { CHANGED, readHoldings } from "@/lib/collection";
import { byNumber, raritiesOf } from "@/lib/set-cards";

const ORDERS = [["value", "Most expensive"], ["number", "Card number"]];
const KIND = { sold: (f) => `${f.used} ${f.used === 1 ? "sale" : "sales"}`, range: () => "rough guide", guide: () => "European average", under: () => "European average" };
const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Every card in the set, and its boxes on a tab of their own. All of it is in the page's HTML; this only orders and finds. */
export default function SetCards({ cards, sealed = 0, children }) {
  const [tab, setTab] = useState("cards"), [rarity, setRarity] = useState(""), [mine, setMine] = useState(""), [held, setHeld] = useState(null);
  // What somebody owns is on their device, so it is only known here.
  useEffect(() => {
    const sync = () => setHeld(new Set(readHoldings().map((h) => h.id)));
    sync();
    window.addEventListener(CHANGED, sync);
    return () => window.removeEventListener(CHANGED, sync);
  }, []);
  const rarities = useMemo(() => raritiesOf(cards), [cards]), some = held && cards.some((c) => held.has(c.id));
  // What each icon under a card means: only the versions this set has.
  const legend = useMemo(() => [...new Map([["any", { key: "any", label: "Standard" }], ...cards.flatMap((c) => c.others.map((v) => [v.key, v]))]).values()], [cards]);
  const [order, setOrder] = useState("value"), [text, setText] = useState("");
  const shown = useMemo(() => {
    const words = plain(text).split(/\s+/).filter(Boolean);
    const list = cards.filter((c) => { const s = plain(`${c.name} ${c.number} ${c.rarity}`); return words.every((w) => s.includes(w)) && (!rarity || c.rarity === rarity) && (!mine || held?.has(c.id) === (mine === "have")); });
    return list.sort(order === "number" ? byNumber : (a, b) => b.fig.pence - a.fig.pence || byNumber(a, b));
  }, [cards, order, text, rarity, mine, held]);
  return (
    <>
      {sealed > 0 && <div className="subtabs settabs"><button type="button" aria-pressed={tab === "cards"} onClick={() => setTab("cards")}>Cards <em>{cards.length}</em></button><button type="button" aria-pressed={tab === "sealed"} onClick={() => setTab("sealed")}>Sealed <em>{sealed}</em></button></div>}
      {sealed > 0 && <div hidden={tab !== "sealed"}>{children}</div>}
      <div hidden={tab !== "cards"}>
      <div className="setbar">
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name or number" aria-label="Find a card in this set" />
        <span className="seg">{ORDERS.map(([k, l]) => <button key={k} type="button" aria-pressed={order === k} onClick={() => setOrder(k)}>{l}</button>)}</span>
        <span className="micro" role="status">{shown.length === cards.length ? `${cards.length} cards` : `${shown.length} of ${cards.length} cards`}</span>
      </div>
      {(rarities.length > 1 || some) && (
        <div className="raritybar">
          {rarities.length > 1 && <span className="seg" role="group" aria-label="Rarity">{[["", cards.length], ...rarities].map(([r, n]) => <button key={r} type="button" aria-pressed={rarity === r} onClick={() => setRarity(r)}>{r || "All"} <em>{n}</em></button>)}</span>}
          {some && <span className="seg" role="group" aria-label="Your collection">{[["", "All"], ["have", "I own"], ["need", "I don’t"]].map(([k, l]) => <button key={k} type="button" aria-pressed={mine === k} onClick={() => setMine(k)}>{l}</button>)}</span>}
        </div>
      )}
      {!shown.length && <p className="says">No card here matches that.</p>}
      {legend.length > 1 && <p className="verkey">{legend.map((v) => <span key={v.key}><VersionIcon kind={v.key} />{v.label}</span>)}</p>}
      <div className="gallery every">
        {shown.map((c) => (
          <div className="shelf-v" key={c.id || c.q}>
          {/* Most of these have no page for Google, so it isn't sent to them. */}
          <a className="shelf" href={cardPath(c.q)} rel={c.page ? undefined : "nofollow"}>
            <span className="stand"><CardArt src={c.image} alt={c.name} /></span>
            <b className="amount" data-guide={c.fig.kind !== "sold" || undefined}>{c.fig.kind === "none" ? "No price yet" : c.fig.kind === "under" ? "Under £1" : c.fig.kind === "range" ? rangeOf(c.fig) : gbp(c.fig.pence)}</b>
            <b>{c.name}</b>
            <span>{[c.number, c.rarity].filter(Boolean).join(", ")}</span>
            {KIND[c.fig.kind] && <span>{KIND[c.fig.kind](c.fig)}</span>}
          </a>
          {c.others.length > 0 && <span className="vers">{[{ key: "any", label: "Standard", pence: c.fig.kind === "sold" ? c.fig.pence : null }, ...c.others].map((v) => {
            const says = `${v.label}${v.pence ? `, ${gbp(v.pence)}` : ""}`;
            return <a key={v.key} href={cardPath(withVariant(c.q, v.key))} rel={v.key === "any" && c.page ? undefined : "nofollow"} title={says} aria-label={`${c.name} ${c.number || ""}, ${says}`}><VersionIcon kind={v.key} /></a>;
          })}</span>}
          </div>
        ))}
      </div>
      </div>
    </>
  );
}
