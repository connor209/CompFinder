"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { shareBundle } from "@/lib/share-link";

/**
 * The answer as a PNG — saved, copied, or handed to the share sheet.
 *
 * The job this replaces is the snipping tool: someone answering "what's this
 * worth?" in a group screenshots the screen, and a snipped rectangle carries
 * no mark, no date and whatever else was on screen at the time.
 *
 * DESKTOP MUST NOT GET THE SHARE SHEET. The first version gated on
 * `navigator.canShare({files})`, which reads like a mobile check and is not:
 * Chrome and Edge on Windows implement Web Share with files, so a desktop
 * click opened the Windows share dialog — from which the only route to a
 * pasteable image was, of all things, the snipping tool. The pointer is the
 * signal that actually matters here, not the API's presence.
 *
 * So: a coarse pointer gets Share, because a saved file on a phone is three
 * taps from the conversation it was meant for. Everything else gets a plain
 * download, plus Copy where the clipboard takes images — which is the whole
 * job in one click for anyone pasting into a Facebook comment box.
 *
 * A picture can't be tapped, so a phone share carries the link as well
 * (lib/share-link.js), and Copy link is on every device: an app that throws
 * half a share away does it without telling us.
 */
export default function ShareButton({ payload, filename, link, words }) {
  // Which button is busy, and how it went. The others stay where they are.
  const [state, setState] = useState({});
  const [touch, setTouch] = useState(false);
  const [can, setCan] = useState({});
  // The rendered PNG, kept so Copy-then-Save doesn't draw it twice.
  const cached = useRef({ key: null, blob: null });
  const timer = useRef(null);

  useEffect(() => {
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    setCan({
      image: typeof window.ClipboardItem === "function" && !!navigator.clipboard?.write,
      text: !!navigator.clipboard?.writeText
    });
    return () => clearTimeout(timer.current);
  }, []);

  const png = useCallback(async () => {
    const key = JSON.stringify(payload);
    if (cached.current.key === key && cached.current.blob) return cached.current.blob;
    const res = await fetch(`/card/${encodeURIComponent(payload.query)}/share.png`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`share.png ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
    }
    const blob = await res.blob();
    cached.current = { key, blob };
    return blob;
  }, [payload]);

  function show(on, is, forMs) {
    clearTimeout(timer.current);
    setState({ on, is });
    if (forMs) timer.current = setTimeout(() => setState({}), forMs);
  }

  function fail(on, err) {
    // AbortError is the visitor dismissing the share sheet, which is not a
    // failure and must not be reported as one.
    if (err && err.name === "AbortError") return show();
    // The phone only opens its sheet just after a tap, and drawing the picture
    // can outlast that. It's drawn now, so the next tap is instant.
    if (on === "save" && touch && err && err.name === "NotAllowedError") return show(on, "ready");
    console.error("Sharing failed:", err);
    show(on, "error", 3200);
  }

  async function save() {
    if (state.is === "working") return;
    show("save", "working");
    try {
      if (touch && navigator.share) {
        const canShare = navigator.canShare && navigator.canShare.bind(navigator);
        const bundle = (blob) => shareBundle({ file: new File([blob], filename, { type: "image/png" }), words, link, canShare });
        // Asked with a stand-in first, so a phone that won't take a picture isn't kept waiting for one.
        let data = bundle(new Blob(["x"]));
        if (data && data.files) data = bundle(await png());
        if (data) {
          await navigator.share(data);
          return show();
        }
      }

      const blob = await png();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Revoked late: Safari has been known to cancel the download if the URL
      // dies in the same tick as the click.
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      show("save", "done", 2400);
    } catch (err) {
      fail("save", err);
    }
  }

  async function copy() {
    if (state.is === "working") return;
    show("image", "working");
    try {
      // The blob is passed as a PROMISE. Safari requires the ClipboardItem to
      // be constructed synchronously inside the gesture, and Chrome accepts
      // the same shape — awaiting the fetch first works in one and not the
      // other.
      await navigator.clipboard.write([new window.ClipboardItem({ "image/png": png() })]);
      show("image", "done", 2400);
    } catch (err) {
      fail("image", err);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      show("link", "done", 2400);
    } catch (err) {
      fail("link", err);
    }
  }

  const label = (on, idle, done) => {
    if (state.on !== on) return idle;
    return { working: "Making it…", ready: "Ready. Tap to share", done, error: "Didn't work. Try again" }[state.is] || idle;
  };
  const busy = state.is === "working";

  return (
    <span className="sharebtns" aria-live="polite">
      <button className="sharebtn" type="button" onClick={save} disabled={busy}>{label("save", touch ? "Share" : "Save image", "Saved ✓")}</button>
      {can.image && !touch && <button className="sharebtn" type="button" onClick={copy} disabled={busy}>{label("image", "Copy image", "Copied ✓")}</button>}
      {can.text && <button className="sharebtn" type="button" onClick={copyLink} disabled={busy}>{label("link", "Copy link", "Copied ✓")}</button>}
    </span>
  );
}
