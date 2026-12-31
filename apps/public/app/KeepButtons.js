"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CHANGED, readHoldings, readWatch, today, writeHoldings, writeWatch } from "@/lib/collection";

/** Watch this card / I own this card. Both write to this device and nowhere else. */
export default function KeepButtons({ card, printing = "plain" }) {
  const [watching, setWatching] = useState(false);
  const [owned, setOwned] = useState(0);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const sync = () => {
      setWatching(readWatch().some((w) => w.id === card.id));
      setOwned(readHoldings().filter((h) => h.id === card.id).reduce((n, h) => n + h.qty, 0));
    };
    sync();
    window.addEventListener(CHANGED, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(CHANGED, sync); window.removeEventListener("storage", sync); };
  }, [card.id]);
  if (!card?.id) return null;
  const row = { id: card.id, q: card.q, name: card.name, number: card.number, set: card.set, image: card.image, added: today() };
  const save = (ok) => setFull(!ok);
  return (
    <div className="keep">
      <button type="button" className="btn ghost" aria-pressed={watching}
        onClick={() => save(writeWatch(watching ? readWatch().filter((w) => w.id !== card.id) : [row, ...readWatch()]))}>
        {watching ? "On your wishlist" : "Add to wishlist"}
      </button>
      <button type="button" className="btn ghost"
        onClick={() => {
          const list = readHoldings();
          const same = list.find((h) => h.id === card.id && (h.condition === "Unknown" || (h.condition === "NM" && !h.said)) && h.printing === printing && h.costPence == null && !h.ownPence);
          save(writeHoldings(same ? list.map((h) => (h === same ? { ...h, qty: h.qty + 1 } : h)) : [{ ...row, key: `${card.id}-${Date.now()}`, qty: 1, condition: "Unknown", printing }, ...list]));
        }}>
        {owned ? `I own ${owned}, add another` : "I own this"}
      </button>
      {(watching || owned > 0) && <Link className="link" href={owned ? "/collection" : "/wishlist"}>{owned ? "See your collection" : "See your wishlist"}</Link>}
      {full && <p className="micro">This browser wouldn&rsquo;t save that. Private browsing usually blocks it.</p>}
    </div>
  );
}
