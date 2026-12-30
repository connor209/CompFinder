"use client";
import { useEffect, useState } from "react";
import { longDate } from "@/lib/market/format";
import { exact } from "@/lib/studio/post";
import { evidenceCsv, howItIsWorkedOut } from "@/lib/studio/evidence";
import { searchOf, versionOf } from "@/lib/studio/versions";

export const readSales = (items, basis) => fetch(`/api/studio/evidence?ids=${items.map((x) => x.id).join(",")}&basis=${basis}&v=${items.filter((x) => versionOf(x) !== "plain").map((x) => `${x.id}:${x.version}`).join(",")}`).then((x) => x.json()).catch(() => ({ error: "Can't reach the site. Check your connection." }));
// Plain links on purpose: these are ours to click, so they carry no affiliate tag.
const soldOn = (q) => `https://www.ebay.co.uk/sch/i.html?${new URLSearchParams({ _nkw: q, LH_Sold: "1", LH_Complete: "1", _sop: "13" })}`;

function Sales({ rows }) {
  return <div className="rows">{rows.map((s, i) => (
    <div className="row saw" key={i}>
      <span className="rowprice">{exact(s.pence)}</span>
      <span className="note">{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}
        <span className="micro">{[s.day && longDate(s.day), s.from === "UK" ? "UK seller" : s.from, s.post ? `${exact(s.item)} + ${exact(s.post)} postage` : "no postage listed", s.share != null && `counts ${Math.round(s.share * 100)}%`].filter(Boolean).join(" · ")}</span>
        {s.why && <span className="micro">{s.why}</span>}
      </span>
    </div>
  ))}</div>;
}

/** Every sale behind one card's price on the post, counted and not. */
export function Evidence({ x, basis, posted, onUse }) {
  const [e, setE] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { let on = true; setE(null); setError(""); readSales([x], basis).then((r) => { if (!on) return; if (r.ok) setE(r.sales[x.id] || { none: true }); else setError(r.error); }); return () => { on = false; }; }, [x.id, x.version, basis, posted, x.at]);
  if (error) return <p className="caveat" role="alert">{error}</p>;
  if (!e) return <p className="micro">Getting the sales…</p>;
  const search = <a className="link" href={soldOn(searchOf(x))} target="_blank" rel="noopener noreferrer">Same search on eBay</a>;
  if (e.none) return <p className="micro">The sales behind this one weren&rsquo;t kept. {search}</p>;
  const moved = e.pence !== posted && e.pence != null;
  return (
    <div className="evidence">
      {e.used.length > 0 && <p className="micro">{howItIsWorkedOut(basis)}</p>}
      <p className="micro">Looked up {longDate(e.at)} by searching &ldquo;{searchOf(x)}&rdquo;. {search}</p>
      {moved && <p className="caveat" data-tone="info">These sales come to {exact(e.pence)}, and the post says {exact(posted)}: the card has been looked up again since. <button type="button" className="link" onClick={() => onUse(e)}>Use {exact(e.pence)}</button></p>}
      <h3 className="sub-h">{e.used.length} counted</h3>
      {e.used.length ? <Sales rows={e.used} /> : <p className="micro">None, so there is no price.</p>}
      {e.left.length > 0 && <details><summary>{e.left.length} left out, and why</summary><Sales rows={e.left} /></details>}
    </div>
  );
}

/** The same for the whole post, as a spreadsheet. */
export function SaveSales({ items, basis, name }) {
  const [said, setSaid] = useState("");
  const save = async () => {
    setSaid("Getting the sales…");
    const r = await readSales(items, basis);
    if (!r.ok) { setSaid(r.error); return; }
    const csv = evidenceCsv(items.map((x) => ({ name: `${x.name} ${x.number || ""}`.trim(), posted: x[basis], at: x.at, evidence: r.sales[x.id] })));
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: `${name || "post"}-sales.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setSaid("");
  };
  return <p className="micro"><button type="button" className="link" onClick={save}>Save every sale as a spreadsheet</button> {said || "To check the prices by hand. Costs no lookups."}</p>;
}
