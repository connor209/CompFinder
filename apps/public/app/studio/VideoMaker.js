"use client";
import { useEffect, useRef, useState } from "react";
import { videoPlan } from "@/lib/studio/video-plan";

const NO = "This browser can't make videos. Use an up to date Chrome, Edge or Safari.";

/**
 * "Save video" for a saved post. The video is drawn and written on this device,
 * and everything that does it is fetched by the press, so nobody else pays for it.
 */
export default function VideoMaker({ post }) {
  const [made, setMade] = useState(null);
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const job = useRef(null);
  const plan = videoPlan(post);
  const name = `lastcomp-${post.code}.mp4`;

  // A video of the post as it was is no use once the post has changed.
  useEffect(() => () => { job.current?.abort(); }, [post.code, post.updatedAt]);
  useEffect(() => { setMade(null); setSaid(""); setBusy(false); }, [post.code, post.updatedAt]);
  useEffect(() => () => { if (made) URL.revokeObjectURL(made.url); }, [made]);

  const download = (url) => { const a = Object.assign(document.createElement("a"), { href: url, download: name }); document.body.append(a); a.click(); a.remove(); };
  const make = async () => {
    if (made) return download(made.url);
    if (typeof VideoEncoder === "undefined") return setSaid(NO);
    const ctl = new AbortController();
    job.current = ctl;
    setBusy(true); setSaid("Getting the pictures…");
    try {
      const { makeVideo } = await import("@/lib/studio/video");
      const { blob, secs, blanks } = await makeVideo(post, { signal: ctl.signal, onProgress: (p) => setSaid(`Making the video: ${Math.round(p * 100)}%`) });
      if (ctl.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      setMade({ url, file: new File([blob], name, { type: "video/mp4" }) });
      setSaid(`Video saved: ${Math.round(secs)} seconds, ${(blob.size / 1e6).toFixed(1)}MB.${blanks ? ` ${blanks} had no picture, so ${blanks === 1 ? "it shows as a blank card" : "they show as blank cards"}.` : ""}`);
      download(url);
    } catch (err) {
      if (!ctl.signal.aborted) { console.error("studio video:", err); setSaid(/^(This browser|Sign in)/.test(err?.message) ? err.message : "The video didn't work. Try again, or try another browser."); }
    } finally { if (job.current === ctl) setBusy(false); }
    return undefined;
  };
  const share = async () => {
    if (!navigator.canShare?.({ files: [made.file] })) return download(made.url);
    try { await navigator.share({ files: [made.file] }); } catch (err) { if (err?.name !== "AbortError") setSaid("Sharing didn't work. Save the video instead."); }
    return undefined;
  };
  return (
    <div className="video">
      <div className="keep">
        <button type="button" className="btn" disabled={busy} onClick={make}>{busy ? "Making the video…" : made ? "Save video again" : "Save video"}</button>
        {made && <button type="button" className="btn ghost phone-only" onClick={share}>Share video</button>}
        {busy && <button type="button" className="link" onClick={() => { job.current?.abort(); setBusy(false); setSaid("Stopped."); }}>Stop</button>}
      </div>
      <p className="micro" role="status">{said || `For Reels, TikTok and Shorts: about ${Math.round(plan.secs)} seconds, no sound. Add music in the app.${plan.cut ? ` It shows the first ${plan.shown} of ${post.items.length}.` : ""}`}</p>
      {made && <video src={made.url} controls playsInline muted width="1080" height="1920" />}
    </div>
  );
}
