"use client";
import { useEffect, useId, useRef, useState } from "react";

/**
 * The "i" beside a heading or a figure: what it means, for whoever wants to
 * know. Opens on hover, a tap or the keyboard, and stays open while the mouse
 * is on it, so a link inside can be pressed.
 *
 * The page itself says the figure and what kind it is. Anything longer goes in
 * here. Never in here: that a link is an ad, or a warning about this price.
 */
export function Info({ about, children }) {
  const [open, setOpen] = useState(false), [at, setAt] = useState(null);
  const wrap = useRef(null), tip = useRef(null), pinned = useRef(false), timer = useRef(0), id = useId();
  const close = () => { pinned.current = false; setOpen(false); };
  const soon = (fn, ms) => { clearTimeout(timer.current); timer.current = setTimeout(fn, ms); };
  useEffect(() => () => clearTimeout(timer.current), []);

  // Kept inside the window, and above the button when there's no room under it.
  useEffect(() => {
    if (!open) { setAt(null); return undefined; }
    const b = wrap.current.getBoundingClientRect(), t = tip.current.getBoundingClientRect();
    const wide = document.documentElement.clientWidth, x = Math.max(14, Math.min(wide - t.width - 14, b.left + b.width / 2 - t.width / 2));
    setAt({ left: x - b.left, up: b.bottom + t.height + 80 > window.innerHeight && b.top > t.height + 16 });
    const away = (e) => { if (!wrap.current?.contains(e.target)) close(); };
    const key = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [open]);

  return (
    <span className="info" ref={wrap}
          onPointerEnter={(e) => { if (e.pointerType === "mouse") soon(() => setOpen(true), 90); }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse" && !pinned.current) soon(close, 180); }}>
      <button type="button" aria-label={`About ${about}`} aria-expanded={open} aria-controls={id}
              onClick={() => { clearTimeout(timer.current); if (open && pinned.current) close(); else { pinned.current = true; setOpen(true); } }}>i</button>
      <span className="tipbox" id={id} ref={tip} hidden={!open} data-up={at?.up || undefined} style={at ? { left: at.left } : { visibility: "hidden" }}>{children}</span>
    </span>
  );
}

/** A section heading with its "i". The two sit side by side, so the heading is still only its own words. */
export function H2({ info, about, children }) {
  return info ? <div className="h-i"><h2>{children}</h2><Info about={about || "this"}>{info}</Info></div> : <h2>{children}</h2>;
}
