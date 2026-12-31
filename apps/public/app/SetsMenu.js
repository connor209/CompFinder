"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ERAS } from "@/lib/eras";

let kept = null;
/** Asked for the first time the menu opens, and once a visit. */
const load = () => (kept ||= fetch("/api/sets-menu").then((r) => r.json()).then((r) => (r.ok ? new Map(r.eras.map((e) => [e.key, e.sets])) : Promise.reject())).catch(() => { kept = null; return null; }));

/**
 * "Sets" with a menu under it: the eras, then the sets in the one you're on.
 * Hovering opens it, and so does the arrow beside it, which is how a keyboard
 * or a finger gets in. On a phone it is only the tab, and /sets has the eras.
 */
export default function SetsMenu({ current, children }) {
  const [open, setOpen] = useState(false), [era, setEra] = useState(ERAS[0].key), [sets, setSets] = useState(null);
  const box = useRef(null), wait = useRef(null), arrow = useRef(null);
  useEffect(() => () => clearTimeout(wait.current), []);
  useEffect(() => { let alive = true; if (open && !sets) load().then((m) => alive && setSets(m || new Map())); return () => { alive = false; }; }, [open, sets]);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, [open]);
  // A moment's grace each way: passing over the word doesn't open it, and cutting a corner doesn't shut it.
  const soon = (to, ms) => (e) => { if (e.pointerType !== "mouse") return; clearTimeout(wait.current); wait.current = setTimeout(() => setOpen(to), ms); };
  const shut = () => { clearTimeout(wait.current); setOpen(false); };
  const picked = ERAS.find((e) => e.key === era), list = sets?.get(era);
  return (
    <span className="navdrop" ref={box} onPointerEnter={soon(true, 90)} onPointerLeave={soon(false, 220)}
          onKeyDown={(e) => { if (e.key === "Escape" && open) { shut(); arrow.current?.focus(); } }} onBlur={(e) => { if (e.relatedTarget && !box.current.contains(e.relatedTarget)) shut(); }}>
      <Link href="/sets" aria-current={current ? "page" : undefined} onClick={shut}>{children}</Link>
      <button type="button" ref={arrow} aria-expanded={open} aria-controls="sets-menu" aria-label="Sets by era" onClick={() => { clearTimeout(wait.current); setOpen(!open); }}><svg viewBox="0 0 12 8" aria-hidden="true"><path d="M1.5 1.5 6 6l4.5-4.5" /></svg></button>
      <div className="setsmenu" id="sets-menu" hidden={!open}>
        <ul>
          {ERAS.map((e) => <li key={e.key}><Link href={`/sets?era=${e.key}`} prefetch={false} data-on={e.key === era || undefined} onPointerEnter={() => setEra(e.key)} onFocus={() => setEra(e.key)} onClick={shut}>{e.label}</Link></li>)}
        </ul>
        <div>
          <p>{picked.label}</p>
          {!sets ? <p className="micro">Finding the sets&hellip;</p> : list?.length ? <div className="sm-sets">{list.map((s) => <Link key={s.slug} href={`/set/${s.slug}`} prefetch={false} onClick={shut}>{s.name}</Link>)}</div>
            : <p className="micro">Couldn&rsquo;t load the list.</p>}
          <Link className="link" href={`/sealed?era=${era}`} prefetch={false} onClick={shut}>{picked.label} sealed</Link>
        </div>
      </div>
    </span>
  );
}
