"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { gbp } from "@/lib/money";
import { INK, Mark, Note } from "./Brand";
import { STEP_MS, stepFor } from "@/lib/progress-steps";
import { DEFAULT_SOLD_WINDOW } from "@/lib/windows";

// Re-exported for the client screens that already import it from here. It is
// DEFINED in lib/money.js because this module is "use client", which makes
// every export a client reference — callable from a client component, and a
// request-time throw from a server one. See that file.
export { gbp };

/** The name, always on one line. */
export function Wordmark({ href = "/", id }) {
  // Link, not <a>: a full document load would replay the launch splash.
  const El = href ? Link : "span";
  return <El className="wordmark" id={id} href={href || undefined} aria-label="Last Comp">Last<i>Comp</i></El>;
}

/**
 * Card art, or a plain card back that stands in for it.
 *
 * Plenty of cards have no picture (nothing at all for Japanese sets), so the
 * stand-in is an ordinary state and holds the same box. A URL that fails to
 * load falls back to it too: the images come from a third party.
 *
 * `big` asks for the larger scan, for the one card a page is about. If that
 * one won't load it tries the small picture before giving up.
 */
export function CardArt({ src, alt, className = "", big = false, noun = " card" }) {
  const large = big && src ? src.replace(/\/low\.webp$/i, "/high.webp").replace(/_400w\.jpg$/, "_in_1000x1000.jpg") : src;
  const [failed, setFailed] = useState(0);
  const img = useRef(null);
  // A picture can fail before this script has loaded, and its error event is
  // gone by then, so ask the one already on the page.
  useEffect(() => { if (img.current?.complete && !img.current.naturalWidth) setFailed((n) => n + 1); }, []);
  const url = failed === 0 ? large : failed === 1 && large !== src ? src : null;
  return (
    <span className={`art ${className}`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={img} src={url} alt={alt ? `${alt}${noun}` : ""} loading={big ? "eager" : "lazy"} decoding="async" onError={() => setFailed((n) => n + 1)} />
      ) : (
        <svg viewBox="0 0 63 88" aria-hidden="true">
          <rect width="63" height="88" fill={INK} /><g transform="translate(7.5 20) scale(.75)"><Mark /></g>
        </svg>
      )}
    </span>
  );
}

/** The way back, above a card or a set. The name is in the bar over it. */
export function Crumb({ back = "/", label, scope = null }) {
  return (
    <div className="crumb">
      {/* Link: as an <a> it reloaded the document and replayed the splash. */}
      <Link className="back" href={back} aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></Link>
      <span className="q">{label}</span>
      {scope ? <span className="scope">{scope}</span> : null}
    </div>
  );
}

/**
 * The cold-card loading state: an indeterminate bar and a line that advances.
 *
 * `stage` comes from useCard and flips on a REAL event (the resolver
 * returning), which is why the first line can promise to be finding the card
 * and be telling the truth. Within a stage the lines are timed, because
 * there is nothing finer to hang them on — see lib/progress-steps.js.
 */
export function SearchProgress({ stage = "resolving", days = DEFAULT_SOLD_WINDOW }) {
  const [elapsed, setElapsed] = useState(0);

  // Restart the clock when the stage changes, so "pricing" begins at its own
  // first line rather than wherever the resolver happened to leave it.
  useEffect(() => {
    setElapsed(0);
    const id = setInterval(() => setElapsed((ms) => ms + STEP_MS), STEP_MS);
    return () => clearInterval(id);
  }, [stage]);

  return (
    <div className="progress" role="status" aria-live="polite">
      <Note>{stepFor(stage, days, elapsed)}</Note>
      <span className="pbar" aria-hidden="true"><span className="pfill" /></span>
    </div>
  );
}
