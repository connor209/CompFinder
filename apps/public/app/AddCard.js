"use client";
import { useEffect, useRef, useState } from "react";
import { queryForCard } from "@/lib/card-query";
import { today } from "@/lib/collection";
import { CardArt } from "./ui";

/** Find a card in the catalogue and hand it back. Same list the search box shows. */
export default function AddCard({ onPick, label }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState([]);
  const [none, setNone] = useState(false);
  const asked = useRef("");
  useEffect(() => {
    const text = q.trim();
    asked.current = text;
    setNone(false);
    if (text.length < 2) { setFound([]); return undefined; }
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/suggest?q=${encodeURIComponent(text)}`).then((x) => x.json());
        if (asked.current !== text) return;
        setFound(r.cards || []); setNone(!(r.cards || []).length);
      } catch { if (asked.current === text) setFound([]); }
    }, 180);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="searchwrap" style={{ marginTop: 14 }}>
      <div className="searchfield"><span className="glyph" aria-hidden="true">＋</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={label} aria-label={label} autoComplete="off" /></div>
      {found.length > 0 && (
        <div className="sugs">
          {found.map((c) => (
            <button type="button" key={c.id} onClick={() => { onPick({ id: c.id, q: queryForCard(c), name: c.name, number: c.number, set: c.set, image: c.image, added: today() }); setQ(""); setFound([]); }}>
              <CardArt src={c.image} alt="" className="xs mini" /><span className="nm">{c.name}</span><span className="mt">{[c.number, c.set].filter(Boolean).join(" · ")}</span>
            </button>
          ))}
        </div>
      )}
      {none && <p className="micro" style={{ marginTop: 8 }}>No card found. Try the name and number, like &ldquo;Umbreon 215&rdquo;.</p>}
    </div>
  );
}
