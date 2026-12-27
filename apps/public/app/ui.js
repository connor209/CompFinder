"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { gbp } from "@/lib/money";
import { MagpieMark, MaggieSays } from "./Maggie";
import { STEP_MS, stepFor } from "@/lib/progress-steps";
import { DEFAULT_SOLD_WINDOW } from "@/lib/windows";

// Re-exported for the client screens that already import it from here. It is
// DEFINED in lib/money.js because this module is "use client", which makes
// every export a client reference — callable from a client component, and a
// request-time throw from a server one. See that file.
export { gbp };

/** The mark: Maggie's head and the name, always on one line. */
export function Wordmark({ href = "/", id }) {
  // Link, not <a>: a full document load would replay the launch splash.
  const El = href ? Link : "span";
  return <El className="wordmark" id={id} href={href || undefined}><MagpieMark /><span>Last Comp</span></El>;
}

/**
 * Card art, or a plain card back that stands in for it.
 *
 * Plenty of cards have no picture (nothing at all for Japanese sets), so the
 * stand-in is an ordinary state and holds the same box. A URL that fails to
 * load falls back to it too: the images come from a third party.
 */
export function CardArt({ src, alt, className = "" }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`art ${className}`}>
      {src && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt ? `${alt} card` : ""} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      ) : (
        <svg viewBox="0 0 63 88" aria-hidden="true">
          <rect width="63" height="88" fill="#2E62C9" /><rect x="5" y="5" width="53" height="78" rx="4" fill="#D9E6FF" />
          <g transform="translate(14 28) scale(.84)"><MagpieMark /></g>
        </svg>
      )}
    </span>
  );
}

/** The way back, above a card or a set. The mark is in the bar over it. */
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
      <MaggieSays>{stepFor(stage, days, elapsed)}</MaggieSays>
      <span className="pbar" aria-hidden="true"><span className="pfill" /></span>
    </div>
  );
}
