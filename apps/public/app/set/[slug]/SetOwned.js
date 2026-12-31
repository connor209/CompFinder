"use client";
import { useEffect, useState } from "react";
import { CHANGED, readHoldings } from "@/lib/collection";

/** How much of the set is in your collection. Read off this device, so it says nothing until the browser has it. */
export default function SetOwned({ cards }) {
  const [n, setN] = useState(null);
  useEffect(() => {
    const sync = () => { const own = new Set(readHoldings().map((h) => h.id)); setN(cards.filter((id) => own.has(id)).length); };
    sync();
    window.addEventListener(CHANGED, sync);
    return () => window.removeEventListener(CHANGED, sync);
  }, [cards]);
  if (!cards.length) return null;
  return (
    <a href="/collection">
      <span>In your collection</span><b>{n ?? 0}<small> of {cards.length}</small></b>
      <span className="ownbar" aria-hidden="true"><i style={{ width: `${((n || 0) / cards.length) * 100}%` }} /></span>
    </a>
  );
}
