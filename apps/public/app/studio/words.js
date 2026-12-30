"use client";
import { useState } from "react";
import { SHAPES, SHAPE_LABELS, captions, formatOf, pagesOf, picturePath } from "@/lib/studio/post";
import VideoMaker from "./VideoMaker";

/** Copy to the clipboard, and say whether it worked. */
export function useCopy() {
  const [said, setSaid] = useState("");
  const copy = async (what, value) => {
    try { await navigator.clipboard.writeText(value); setSaid(`${what} copied`); } catch { setSaid("This browser wouldn't copy. Open the words below and select them."); }
  };
  return [said, copy, setSaid];
}

/** Everything needed to put a saved post out: pictures, words, link. */
export function Outbox({ post, site }) {
  const [shape, setShape] = useState("portrait");
  const [said, copy, setSaid] = useCopy();
  const n = pagesOf(post).length;
  const c = captions(post), worth = formatOf(post) === "worth";
  const src = (i, s = shape) => picturePath(post, s, i);
  const saveAll = async () => {
    for (let i = 1; i <= n; i++) {
      const a = Object.assign(document.createElement("a"), { href: src(i), download: `lastcomp-${post.code}-${shape}${n > 1 ? `-${i}` : ""}.png` });
      document.body.append(a); a.click(); a.remove();
      // Browsers drop downloads fired in the same instant.
      await new Promise((r) => setTimeout(r, 500));
    }
    setSaid(n > 1 ? `${n} pictures saving` : "Picture saving");
  };
  // A phone's share sheet goes straight to Instagram with the pictures attached.
  const share = async () => {
    try {
      const files = await Promise.all(Array.from({ length: n }, async (_, i) => new File([await (await fetch(src(i + 1))).blob()], `lastcomp-${post.code}-${i + 1}.png`, { type: "image/png" })));
      if (!navigator.canShare?.({ files })) return void saveAll();
      await navigator.share({ files });
    } catch (err) { if (err?.name !== "AbortError") setSaid("Sharing didn't work. Save the pictures instead."); }
  };
  return (
    <div className="outbox">
      <span className="seg" role="group" aria-label="Shape">{Object.keys(SHAPES).map((s) => <button key={s} type="button" aria-pressed={s === shape} onClick={() => setShape(s)}>{SHAPE_LABELS[s]}</button>)}</span>
      <div className="slides">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {Array.from({ length: n }, (_, i) => <img key={shape + i} src={src(i + 1)} alt={`${post.title}, picture ${i + 1} of ${n}`} loading="lazy" width={SHAPES[shape][0]} height={SHAPES[shape][1]} />)}
      </div>
      <div className="keep">
        <button type="button" className="btn" onClick={saveAll}>Save {n > 1 ? `${n} pictures` : "picture"}</button>
        <button type="button" className="btn ghost phone-only" onClick={share}>Share</button>
        {worth ? <>
          <button type="button" className="btn ghost" onClick={() => copy("Reply", c.comment)}>Copy the reply</button>
          <button type="button" className="btn ghost" onClick={() => copy("Reply with no link", c.plain)}>Copy it with no link</button>
        </> : <>
          <button type="button" className="btn ghost" onClick={() => copy("Instagram words", c.instagram)}>Copy for Instagram</button>
          <button type="button" className="btn ghost" onClick={() => copy("X words", c.x)}>Copy for X</button>
          <button type="button" className="btn ghost" onClick={() => copy("X reply", c.reply)}>Copy X reply</button>
        </>}
        <button type="button" className="btn ghost" onClick={() => copy("Link", `${site}/p/${post.code}`)}>Copy link</button>
      </div>
      <p className="micro" role="status">{said || `Leads to lastcomp.co.uk/p/${post.code}. ${worth ? "Some groups take links down: the address is on the picture too." : "Use the link as a story sticker."}`}</p>
      {!worth && <VideoMaker post={post} />}
      <details className="post"><summary>Read the words</summary>{worth ? <pre>{c.comment}</pre> : <><pre>{c.instagram}</pre><pre>{c.x}</pre><pre>{c.reply}</pre></>}<pre>{`Picture description: ${c.alt}`}</pre>{c.answers && <pre>{`Description of the picture with the answers: ${c.answers}`}</pre>}</details>
    </div>
  );
}
