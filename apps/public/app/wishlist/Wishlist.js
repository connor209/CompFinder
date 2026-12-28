"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { relFor } from "@compfinder/core/epn.js";
import { ebaySearchUrl } from "@compfinder/core/marketplace.js";
import { cardCustomId } from "@/lib/epn-tag";
import { readWatch, writeWatch } from "@/lib/collection";
import { hitsOf, isHit, marks, readTold, writeTold } from "@/lib/hits";
import { useLive } from "@/lib/use-live";
import { cardPath, money, pctText, tone } from "@/lib/market/format";
import AddCard from "../AddCard";
import { CardArt } from "../ui";
import { AdNote, Note, PageHead } from "../Brand";

export default function Wishlist() {
  const [list, setList] = useState(null);
  const [sort, setSort] = useState("added");
  useEffect(() => { setList(readWatch()); }, []);
  const { live, state } = useLive((list || []).map((w) => w.id));
  const save = (next) => { setList(next); writeWatch(next); };
  const priceOf = (w) => live.get(w.id)?.soldPence ?? live.get(w.id)?.guidePence ?? null;
  const hit = (w) => isHit(w, live.get(w.id));
  // Seen here, so the front page needn't say it again.
  useEffect(() => { if (list && live.size) writeTold([...readTold(), ...marks(hitsOf(list, live))]); }, [list, live]);
  const rows = [...(list || [])].sort((a, b) => sort === "added" ? 0
    : sort === "price" ? (priceOf(b) ?? -1) - (priceOf(a) ?? -1)
    : (live.get(b.id)?.month ?? -9) - (live.get(a.id)?.month ?? -9));
  const hits = rows.filter(hit).length;

  return (
    <main>
      <PageHead title="Wishlist">The cards you want, and what you&rsquo;d pay. Kept on this device only.</PageHead>
      <div className="sheet"><div className="screen">
      <AddCard onPick={(c) => save([c, ...list.filter((w) => w.id !== c.id)])} label="Add a card you want" />
      {hits > 0 && <p className="notice">{hits === 1 ? "One card is" : `${hits} cards are`} at or under your price.</p>}
      {state === "error" && <p className="caveat" style={{ marginTop: 10 }}>Some prices couldn&rsquo;t be read just now. Reload to try again.</p>}
      {list && !list.length && <div className="empty"><Note>Nothing here yet. Search above, or press Add to wishlist on any card.</Note>
        <ol className="steps"><li>Add a card you want, like <Link className="link" href={cardPath("Umbreon VMAX 215 Evolving Skies")}>Umbreon VMAX 215</Link>.</li><li>Type what you&rsquo;d pay for it.</li><li>When it sells for that on eBay UK, the front page tells you next time you visit.</li></ol></div>}
      {rows.length > 1 && (
        <div className="boardhead" style={{ margin: "38px 0 8px" }}>
          <h2>{rows.length} cards</h2>
          <span className="seg">{[["added", "Newest"], ["price", "Most expensive"], ["move", "Rising"]].map(([k, l]) => <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>)}</span>
        </div>
      )}
      {rows.length > 0 && <AdNote>It costs you nothing extra.</AdNote>}
      {rows.length > 0 && <div className="board wide wish">
        {rows.map((w) => {
          const c = live.get(w.id);
          const p = priceOf(w);
          return (
            <div className="keeprow" key={w.id} data-hit={hit(w) || undefined}>
              <Link href={cardPath(w.q)} className="keepcard">
                <CardArt src={w.image || c?.image} alt={w.name} className="xs" />
                <span className="who"><b>{w.name}</b><span>{[w.number, w.set].filter(Boolean).join(" · ")}</span></span>
              </Link>
              <span className="fig"><b className="big">{p == null ? (state === "loading" ? "…" : "—") : money(p)}</b>
                <span>{c?.soldPence ? `UK, ${c.soldUsed} sales` : c?.guidePence ? "guide price" : "no price yet"}{c?.month != null && <> · <span className="pct" data-tone={tone(c.month)}>{pctText(c.month)}</span> in 30 days</>}</span></span>
              <span className="keeptools">
                <label><span>I&rsquo;d pay £</span><input key={w.targetPence ?? "none"} inputMode="decimal" defaultValue={w.targetPence ? (w.targetPence / 100).toString() : ""} aria-label={`What you'd pay for ${w.name}`}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  onBlur={(e) => { const n = Math.round(parseFloat(e.target.value.replace(/[^0-9.]/g, "")) * 100); const t = n > 0 ? n : null; if (t !== w.targetPence) save(list.map((x) => (x.id === w.id ? { ...x, targetPence: t } : x))); }} /></label>
                <a className="link" href={ebaySearchUrl(w.q, { sold: false, customId: cardCustomId("watch-row", w) })} target="_blank" rel={relFor("https://www.ebay.co.uk/", "noopener noreferrer")}>On eBay</a>
                <button type="button" className="link quiet" onClick={() => save(list.filter((x) => x.id !== w.id))}>Remove</button>
              </span>
            </div>
          );
        })}
      </div>}
      {rows.length > 0 && <p className="micro basis">&ldquo;UK&rdquo; is what it sells for on eBay UK, from a search in the last five weeks. &ldquo;Guide price&rdquo; is Cardmarket&rsquo;s European average, all conditions together. Only a UK price counts as reaching yours. Open a card for its latest one.</p>}
    </div></div>
    </main>
  );
}
