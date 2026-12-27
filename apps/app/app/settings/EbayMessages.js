"use client";

import { useEffect, useState } from "react";
import Fold from "../panel/Fold";

/** Buyers' eBay messages in Telegram: allow it on eBay, connect a bot, connect a chat, write quick replies. */
const post = (body) => fetch("/api/messages/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ ok: false, error: "Couldn't reach CompFinder." }));
// 16px, or an iPhone zooms in on the box.
const BOX = { border: "1px solid var(--line-strong)", borderRadius: "var(--input-radius)", padding: "9px 10px", font: "16px var(--font-body)", background: "var(--surface-2)", color: "var(--ink)", minHeight: 40, boxSizing: "border-box" };
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "not yet");

export default function EbayMessages() {
  const [s, setS] = useState(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [links, setLinks] = useState(null);
  const [quick, setQuick] = useState([]);

  function take(j) { setS(j); if (j?.quick) setQuick(j.quick); }
  async function load() {
    take(await fetch("/api/messages/setup").then((r) => r.json()).catch(() => ({ ok: false, error: "Couldn't load this." })));
  }
  useEffect(() => { load(); }, []);

  async function run(body, done) {
    setBusy(true); setMsg("");
    const j = await post(body);
    setBusy(false);
    if (!j.ok) { setMsg(j.error || "That didn't work."); return null; }
    if (j.links) setLinks(j.links); else take(j);
    if (done) setMsg(typeof done === "function" ? done(j) : done);
    return j;
  }

  const ready = s?.ok && s.allowed && s.paired;
  const summary = !s ? "Checking…" : !s.ok ? "Not set up" : ready ? `On · @${s.bot} · last checked ${when(s.checkedAt)}` : "Not set up";
  const p = { className: "hint hint-small", style: { margin: "0 0 8px" } };
  const edit = (i, k, v) => setQuick(quick.map((q, n) => (n === i ? { ...q, [k]: v } : q)));

  return (
    <Fold id="settings-messages" title="eBay messages in Telegram" defaultOpen={false} summary={summary}
      alert={msg || s?.error ? <p className="hint hint-small" style={{ marginTop: 6, color: "var(--accent-2)" }}>{msg || s.error}</p> : null}>
      {!s ? <p {...p}>Checking…</p> : !s.ok ? null : !s.connected ? <p {...p}>Connect your eBay account above first.</p> : (
        <div style={{ display: "grid", gap: 16 }}>
          <div>
            <p {...p}><b>1. eBay.</b> {s.allowed ? "Messages are allowed. ✓" : "eBay has to say yes to CompFinder reading and answering your messages."}</p>
            {!s.allowed && <a className="btn btn-primary" href="/api/ebay/connect?messages=1">Allow messages</a>}
          </div>
          <div>
            <p {...p}><b>2. A bot.</b> {s.bot ? <>Connected as <b>@{s.bot}</b>. ✓</> : <>In Telegram, message <a href="https://t.me/BotFather" target="_blank" rel="noreferrer">@BotFather</a>, send <b>/newbot</b>, and paste the token it gives you. Make a new one: the daily posts&apos; bot can&apos;t do both.</>}</p>
            {!s.bot && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Bot token" aria-label="Bot token" style={{ ...BOX, flex: "1 1 200px" }} />
                <button className="btn btn-primary" disabled={busy || !token.trim()} onClick={async () => { if (await run({ action: "bot", token })) setToken(""); }}>Connect bot</button>
              </div>
            )}
          </div>
          {s.bot && (
            <div>
              <p {...p}><b>3. A chat.</b> {s.paired ? `Connected${s.group ? " to a group. Everyone in it can see and answer buyers" : ""}. ✓` : "Open the bot and press Start. The link works once, for 15 minutes."}</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {links ? <>
                  <a className="btn btn-primary" href={links.private} target="_blank" rel="noreferrer">Just me</a>
                  <a className="btn btn-ghost" href={links.group} target="_blank" rel="noreferrer">A group of us</a>
                  <button className="btn btn-ghost" onClick={() => { setLinks(null); load(); }}>I&apos;ve done that</button>
                </> : <button className={`btn ${s.paired ? "btn-ghost" : "btn-primary"}`} disabled={busy} onClick={() => run({ action: "pair" })}>{s.paired ? "Use a different chat" : "Connect a chat"}</button>}
              </div>
            </div>
          )}
          {s.bot && (
            <div>
              <p {...p}><b>Quick replies.</b> Buttons under each message. You still see the words before they go.</p>
              {quick.map((q, i) => (
                <div key={i} style={{ display: "grid", gap: 6, marginBottom: 12 }}>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input value={q.label} maxLength={30} onChange={(e) => edit(i, "label", e.target.value)} placeholder="Button name" aria-label={`Quick reply ${i + 1} button name`} style={{ ...BOX, flex: 1, minWidth: 0 }} />
                    <button className="btn btn-ghost" onClick={() => setQuick(quick.filter((_, n) => n !== i))} aria-label={`Remove quick reply ${i + 1}`}>Remove</button>
                  </div>
                  <textarea value={q.text} maxLength={2000} rows={2} onChange={(e) => edit(i, "text", e.target.value)} placeholder="What it says" aria-label={`Quick reply ${i + 1} message`} style={{ ...BOX, width: "100%", boxSizing: "border-box" }} />
                </div>
              ))}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {quick.length < 6 && <button className="btn btn-ghost" onClick={() => setQuick([...quick, { label: "", text: "" }])}>Add one</button>}
                <button className="btn btn-primary" disabled={busy} onClick={() => run({ action: "quick", quick }, "Saved. New messages will have these buttons.")}>Save quick replies</button>
              </div>
            </div>
          )}
          {s.bot && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {ready && <button className="btn btn-ghost" disabled={busy} onClick={() => run({ action: "check" }, (j) => (j.passed ? `${j.passed} passed on.` : "Checked. Nothing new."))}>{busy ? "Checking…" : "Check now"}</button>}
              <button className="btn btn-ghost" disabled={busy} onClick={() => { if (confirm("Stop sending eBay messages to Telegram? Your bot and quick replies here will be forgotten.")) { setLinks(null); run({ action: "off" }, "Turned off."); } }}>Turn off</button>
            </div>
          )}
        </div>
      )}
    </Fold>
  );
}
