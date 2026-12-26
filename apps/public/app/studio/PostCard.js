"use client";
import { useState } from "react";

const SHAPES = [["portrait", "Instagram, Facebook"], ["landscape", "X"], ["story", "Stories, TikTok"]];

export default function PostCard({ slot, post }) {
  const [shape, setShape] = useState("portrait");
  const [said, setSaid] = useState("");
  const src = `/post/${post.asOf}/${post.kind}/${shape}`;
  const copy = async (what, text) => {
    try { await navigator.clipboard.writeText(text); setSaid(`${what} copied`); } catch { setSaid("This browser wouldn't copy. Select the text below."); }
  };
  return (
    <section className="panel pad13 post">
      <div className="boardhead"><span className="eyebrow">{slot}</span><span className="seg">{SHAPES.map(([k, l]) => <button key={k} type="button" aria-pressed={shape === k} title={l} onClick={() => setShape(k)}>{k}</button>)}</span></div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`${post.title}: ${post.eyebrow}`} />
      <div className="keep">
        <a className="btn" href={src} download={`lastcomp-${post.asOf}-${post.kind}-${shape}.png`}>Save picture</a>
        <button type="button" className="btn ghost" onClick={() => copy("X caption", post.captions.x)}>Copy for X</button>
        <button type="button" className="btn ghost" onClick={() => copy("Caption", post.captions.long)}>Copy for Instagram</button>
      </div>
      <p className="micro" role="status">{said || `Link for the first reply: lastcomp.co.uk${post.path}`}</p>
      <details><summary className="micro">Read the captions</summary><pre>{post.captions.x}</pre><pre>{post.captions.long}</pre></details>
    </section>
  );
}
