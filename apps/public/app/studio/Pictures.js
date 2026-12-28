"use client";
import { useState } from "react";
import { PAGE } from "@/lib/studio/pictures";
import { gbp } from "@/lib/money";
import { CardArt } from "../ui";

const n = (v) => v.toLocaleString("en-GB");
const KINDS = [["", "Everything"], ["card|en", "English cards"], ["card|ja", "Japanese cards"], ["sealed|", "Sealed"]];
const line = (x) => [x.number, x.set, x.lang === "ja" ? "Japanese" : null, x.kind === "sealed" ? "Sealed" : null].filter(Boolean).join(" · ");
const ask = (method, query = "", body) => fetch(`/api/studio/pictures${query}`, { method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) })
  .then((r) => r.json()).catch(() => ({ error: "Can't reach the site. Check your connection." }));

/** Places to look, searched for this item. Google's is for finding the card; the picture has to come from one of the others. */
function places(x) {
  const words = encodeURIComponent([x.name, x.number, x.set].filter(Boolean).join(" "));
  const ja = x.lang === "ja";
  return [
    ["TCGplayer", `https://www.tcgplayer.com/search/pokemon${ja ? "-japan" : ""}/product?q=${encodeURIComponent([x.name, x.number].filter(Boolean).join(" "))}`],
    ...(x.kind === "sealed" ? [] : [["Limitless", `https://limitlesstcg.com/cards${ja ? "/jp" : ""}?q=${encodeURIComponent(x.name)}`]]),
    ...(ja && x.kind === "card" ? [["Japanese Pokémon site", "https://www.pokemon-card.com/card-search/"]] : []),
    ["Google Images", `https://www.google.com/search?tbm=isch&q=${words}+${ja ? "Japanese+" : ""}Pokemon${x.kind === "card" ? "+card" : ""}`]
  ];
}

export default function Pictures({ first }) {
  const [data, setData] = useState(first);
  const [want, setWant] = useState({ kind: "", q: "", all: false, page: 1 });
  const [open, setOpen] = useState(null);
  const [link, setLink] = useState("");
  const [seen, setSeen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  if (first.error) return <p className="says">{first.error}</p>;

  const load = async (next) => {
    setBusy(true); setWant(next);
    const [kind, lang] = next.kind.split("|");
    const r = await ask("GET", `?${new URLSearchParams({ ...(kind && { kind }), ...(lang && { lang }), ...(next.q.trim() && { q: next.q.trim() }), ...(next.all && { all: 1 }), page: next.page })}`);
    if (r.ok) setData(r); else setSaid(r.error);
    setBusy(false);
  };
  const go = (change) => { setSaid(""); shut(); load({ ...want, page: 1, ...change }); };
  const shut = () => { setOpen(null); setLink(""); setSeen(null); };
  const look = async (e) => {
    e.preventDefault(); setBusy(true); setSaid(""); setSeen(null);
    const r = await ask("POST", "", { look: true, link });
    if (r.ok) setSeen(r.url); else setSaid(r.error);
    setBusy(false);
  };
  const save = async (x) => {
    setBusy(true); setSaid("");
    const r = await ask("POST", "", { id: x.id, link: seen });
    if (!r.ok) { setSaid(r.error); setBusy(false); return; }
    shut(); await load(want); setSaid(`${x.name} has its picture. Other pages catch up within the hour.`);
  };
  const takeOff = async (x) => {
    setBusy(true); setSaid("");
    const r = await ask("DELETE", `?id=${x.id}`);
    if (r.ok) { await load(want); setSaid(`The picture you added to ${x.name} is off.`); } else { setSaid(r.error); setBusy(false); }
  };
  const pages = Math.max(1, Math.ceil(data.total / PAGE));

  return (
    <div className="builds pics">
      <p className="says">What we have a price for and no picture of, most expensive first.</p>
      <p className="micro">Find the same card on TCGplayer, Limitless or the Japanese Pokémon card site, and paste the page&rsquo;s address. Check the printing: a stamped or patterned copy is a different card.</p>
      <form className="filters" onSubmit={(e) => { e.preventDefault(); go({}); }}>
        <label className="full">Find one<input value={want.q} onChange={(e) => setWant({ ...want, q: e.target.value })} placeholder="Name, number or set" /></label>
        <label>Show<select value={want.kind} disabled={busy} onChange={(e) => go({ kind: e.target.value })}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        <label>Pictures<select value={want.all ? "1" : ""} disabled={busy} onChange={(e) => go({ all: !!e.target.value })}><option value="">Missing only</option><option value="1">All, to replace a wrong one</option></select></label>
        <button className="btn" disabled={busy}>Search</button>
      </form>
      <p className="says" role="status">{said || `${n(data.total)} ${want.all ? "found" : "with no picture"}`}</p>
      {data.rows.map((x) => (
        <div key={x.id}>
          <button type="button" className="foundrow" aria-expanded={open === x.id} onClick={() => { const was = open; shut(); setSaid(""); if (was !== x.id) setOpen(x.id); }}>
            <CardArt src={x.image} alt="" className={`mini${x.kind === "sealed" ? " product" : ""}`} />
            <span className="who"><b>{x.name}</b><span>{line(x)}</span></span><span className="num">{gbp(x.pence)}</span><span className="tick">{open === x.id ? "Close" : x.image ? "Replace" : "Add"}</span>
          </button>
          {open === x.id && (
            <div className="picform">
              <p className="micro">Look on {places(x).map(([l, href], i) => <span key={l}>{i > 0 && ", "}<a className="link" href={href} target="_blank" rel="noreferrer">{l}</a></span>)}</p>
              <form className="filters" onSubmit={look}>
                <label className="full">The card&rsquo;s page, or its picture<input value={link} onChange={(e) => { setLink(e.target.value); setSeen(null); }} placeholder="Paste the address" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>
                <button className={`btn${seen ? " ghost" : ""}`} disabled={busy || !link.trim()}>{busy ? "Looking…" : "Show me"}</button>
              </form>
              {seen && (
                <div className="piccheck">
                  <CardArt src={seen} alt={x.name} className={x.kind === "sealed" ? "product" : ""} />
                  <div><p><b>Is this {x.name}?</b></p><p className="micro">{line(x)}, {gbp(x.pence)}</p>
                    <button type="button" className="btn" disabled={busy} onClick={() => save(x)}>Use this picture</button></div>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
      {!data.rows.length && <p className="body">{want.q.trim() || want.kind || want.all ? "Nothing matches that." : "Everything has a picture."}</p>}
      {pages > 1 && (
        <div className="keep">
          <button type="button" className="link" disabled={busy || want.page <= 1} onClick={() => { shut(); load({ ...want, page: want.page - 1 }); }}>Dearer</button>
          <span className="micro">Page {n(want.page)} of {n(pages)}</span>
          <button type="button" className="link" disabled={busy || want.page >= pages} onClick={() => { shut(); load({ ...want, page: want.page + 1 }); }}>Cheaper</button>
        </div>
      )}
      {data.added.total > 0 && (
        <>
          <h2>Added by you</h2>
          <p className="micro">{n(data.added.total)} so far{data.added.total > data.added.rows.length ? ", newest shown" : ""}.</p>
          {data.added.rows.map((x) => (
            <div key={x.id} className="mkrow"><CardArt src={x.image} alt="" className={`mini${x.kind === "sealed" ? " product" : ""}`} /><span className="who"><b>{x.name}</b><span>{line(x)}</span></span>
              <button type="button" className="link quiet" disabled={busy} onClick={() => takeOff(x)}>Take it off</button></div>
          ))}
        </>
      )}
    </div>
  );
}
