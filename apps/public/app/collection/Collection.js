"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { conditionName } from "@/lib/condition-ask";
import { CONDITIONS, LIMIT, cleanHoldings, conditionLabel, readCollectionCsv, readHoldings, summarise, toCsv, today, unitValue, worthOverTime, writeHoldings } from "@/lib/collection";
import { compareVisits, dayWords, forgetVisits, localDay, readVisits, rollVisits, snapshot, writeVisits } from "@/lib/since";
import { queryForCard } from "@/lib/card-query";
import { useLive } from "@/lib/use-live";
import { DEFAULT_POSTAGE_PENCE, feeWords, netPence, privateNetPence } from "@/lib/verdict";
import { PRINTINGS, labelOf } from "@/lib/printings";
import { cardPath, money, pctText, tone } from "@/lib/market/format";
import { gbp } from "@/lib/money";
import { Info, H2 } from "../Info";
import AddCard from "../AddCard";
import LineChart from "../LineChart";
import { Way } from "../Pct";
import { CardArt } from "../ui";
import { Note, PageHead } from "../Brand";

const FROM = { sold: "UK sold", guide: "guide price", range: "rough guide", own: "your figure", graded: "set your own value", none: "no price yet" };
const parse = (v) => { const n = parseFloat(String(v).replace(/[^0-9.]/g, "")); return Number.isFinite(n) ? Math.round(n * 100) : null; };

export default function Collection() {
  const [list, setList] = useState(null);
  const [weekly, setWeekly] = useState(null);
  const [sort, setSort] = useState("value");
  const [note, setNote] = useState(null);
  const [since, setSince] = useState(null);
  const file = useRef(null);
  useEffect(() => { setList(readHoldings()); }, []);
  const holdings = list || [];
  const ids = useMemo(() => [...new Set(holdings.map((h) => h.id))].sort((a, b) => a - b), [holdings]);
  const { live, state } = useLive(ids);
  const save = (next) => { setList(cleanHoldings(next)); if (!writeHoldings(next)) setNote("This browser wouldn't save that. Private browsing usually blocks it."); };
  const edit = (key, patch) => save(holdings.map((h) => (h.key === key ? { ...h, ...patch } : h)));

  const idKey = ids.join(",");
  useEffect(() => {
    if (!idKey) { setWeekly(null); return undefined; }
    let alive = true;
    const all = idKey.split(",");
    const parts = Array.from({ length: Math.ceil(all.length / 60) }, (_, i) => all.slice(i * 60, i * 60 + 60));
    Promise.all(parts.map((p) => fetch(`/api/worth?ids=${p.join(",")}`).then((r) => r.json())))
      .then((rs) => { if (alive && rs.every((r) => r.ok)) setWeekly({ dates: rs[0].weekly.dates, series: Object.assign({}, ...rs.map((r) => r.weekly.series)), sold: Object.assign({}, ...rs.map((r) => r.weekly.sold)) }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [idKey]);

  // Prices that failed to load aren't written down, or next time they'd be missing.
  useEffect(() => {
    if (!list) return;
    if (!list.length) { forgetVisits(); setSince(null); return; }
    if (state !== "ready" || !live.size) return;
    const day = localDay();
    const visits = rollVisits(readVisits(), snapshot(list, live), day, new Set(list.map((h) => h.key)));
    writeVisits(visits);
    const moved = compareVisits(visits.prev, list, live);
    setSince(moved && { ...moved, when: dayWords(moved.date, day) });
  }, [list, live, state]);

  const t = summarise(holdings, live);
  const worth = weekly && state === "ready" ? worthOverTime(holdings, weekly, live) : { points: [], cards: 0 };
  const value = (h) => (unitValue(h, live.get(h.id)).pence ?? -1) * h.qty;
  const rows = [...holdings].sort((a, b) => sort === "value" ? value(b) - value(a) : sort === "move" ? (live.get(b.id)?.month ?? -9) - (live.get(a.id)?.month ?? -9) : 0);
  // A real sale is per card: each one loses the fixed fee and its postage.
  const kept = (by) => holdings.reduce((sum, h) => {
    const v = unitValue(h, live.get(h.id)).pence;
    return v == null ? sum : sum + h.qty * Math.max(0, by(v));
  }, 0);

  // Only when the line and the cost cover the same cards, or it compares two different piles.
  const paidLine = t.costed && holdings.every((h) => h.costPence != null) && worth.cards === t.cards ? { value: t.costPence, label: "You paid" } : undefined;

  function download() {
    const url = URL.createObjectURL(new Blob(["\uFEFF" + toCsv(holdings, live)], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `lastcomp-collection-${today()}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function load(f) {
    if (!f) return;
    const got = readCollectionCsv(await f.text());
    if (got.error) { setNote(got.error); return; }
    const room = LIMIT - holdings.length;
    const added = [], missed = [];
    for (const [i, r] of got.rows.entries()) {
      if (added.length >= room) { missed.push(`${r.name} (collection is full at ${LIMIT})`); continue; }
      setNote(`Matching ${i + 1} of ${got.rows.length}: ${r.name}`);
      let card = r.id ? { id: r.id, name: r.name, number: r.number, set: r.set, q: queryForCard(r) } : null;
      if (!card) {
        try {
          const res = await fetch(`/api/resolve?q=${encodeURIComponent([r.name, r.number, r.set].filter(Boolean).join(" "))}`).then((x) => x.json());
          // Only a confident match goes in. Guessing between two printings is
          // how a 60p card becomes a £200 one in your total.
          if (res.confident && res.candidates?.[0]?.id) card = { ...res.candidates[0], q: queryForCard(res.candidates[0]) };
        } catch { /* listed as missed below */ }
      }
      if (!card) { missed.push([r.name, r.number, r.set].filter(Boolean).join(" ")); continue; }
      added.push({ ...card, key: `${card.id}-${Date.now()}-${i}`, added: today(), qty: r.qty, condition: r.condition, said: r.condition !== "Unknown", printing: r.printing, costPence: r.costPence, ownPence: r.ownPence });
    }
    save([...added, ...readHoldings()]);
    const unsaid = added.filter((c) => c.condition === "Unknown").length;
    setNote(`${added.length} added.${unsaid ? ` ${unsaid} had no condition we could read, so ${unsaid === 1 ? "it's" : "they're"} down as Not set.` : ""}${missed.length ? ` ${missed.length} we couldn't be sure of, so add those by hand: ${missed.slice(0, 8).join("; ")}${missed.length > 8 ? `; and ${missed.length - 8} more` : ""}.` : ""}`);
  }

  return (
    <main>
      <PageHead title="Collection" info={
        <>
          <span><b>UK sold</b> is real eBay UK sales, postage included. <b>Guide price</b> is Cardmarket&rsquo;s European average, all conditions together. <b>Rough guide</b> is what &ldquo;pick your card&rdquo; listings charge for that kind of card.</span>
          <span>Set a card&rsquo;s condition and it takes the price for that condition, where enough UK copies sold in it. For most cards they haven&rsquo;t, so a worn card without one says <b>not adjusted for wear</b>: it&rsquo;s at the price for every condition together, and yours may be worth less. Type your own figure under Worth for those, and for graded cards.</span>
          <span>Scarlet &amp; Violet cards have a Version, because a reverse holo or a Master Ball pattern sells for its own price.</span>
        </>}>Kept on this device only, so save a copy now and then.</PageHead>
      <div className="sheet"><div className="screen">

      {holdings.length > 0 && (
        <div className="hero">
          <div>
            <p className="price-l">Your collection is worth about</p>
            <b className="block">{state === "loading" && !live.size ? "…" : money(t.valuePence)}</b>
            {since && <p className="since">{since.flat ? "No real change" : <Way tone={since.deltaPence < 0 ? "down" : "up"}>{since.deltaPence < 0 ? "Down" : "Up"} £{Math.round(Math.abs(since.deltaPence) / 100).toLocaleString("en-GB")}</Way>} since {since.when}
              {since.compared < since.total && <> <Info about="this change">Counts {since.compared} of your {since.total} cards, the ones we can compare fairly.</Info></>}</p>}
            <div className="ln"><span>{t.gainPence < 0 ? "Below" : "Above"} what you paid</span>
              <b>{t.costed ? <span className="pct" data-tone={tone(t.gainPct ?? t.gainPence)}>{money(Math.abs(t.gainPence))}{t.gainPct != null && ` (${pctText(t.gainPct)})`}</span> : "—"}</b></div>
            <div className="ln"><span>In your pocket if you sold it all <Info about="what you’d keep">Each card sold by itself on eBay, with {money(DEFAULT_POSTAGE_PENCE)} spent on postage. eBay&rsquo;s Buyer Protection fee comes off too, because it&rsquo;s inside the price a buyer sees. A business pays {feeWords()} instead, VAT included.</Info></span><b>{money(kept(privateNetPence))}</b></div>
            <div className="ln"><span>The same, as a business seller</span><b>{money(kept(netPence))}</b></div>
            {(!t.costed || t.costed < t.cards || t.unvalued > 0) && <p className="micro">
              {t.costed ? (t.costed < t.cards && `What you paid covers ${t.costed} of ${t.cards} cards. `) : "Add what you paid to see how far up you are. "}
              {t.unvalued > 0 && `${t.unvalued} ${t.unvalued === 1 ? "has" : "have"} no price yet.`}
            </p>}
            {t.worn > 0 && <p className="micro"><b>{money(t.wornPence)}</b> of this is {t.worn} worn {t.worn === 1 ? "card" : "cards"} we couldn&rsquo;t adjust for wear, so it may be less.</p>}
          </div>
          {worth.points.length > 1 && (
            <div>
              <H2 about="this line" info={<>
                <span>The cards you have now, each at today&rsquo;s price and moved back the way its own sales went. A week with no sales keeps the price beside it.</span>
                <span>{[worth.sales && `${worth.sales} ${worth.sales === 1 ? "follows" : "follow"} eBay UK sales of that version`, worth.guide && `${worth.guide} ${worth.guide === 1 ? "follows" : "follow"} the European guide price`, worth.level && `${worth.level} ${worth.level === 1 ? "has" : "have"} no history, so we hold ${worth.level === 1 ? "it" : "them"} level`].filter(Boolean).join("; ")}.</span>
              </>}>Value over time</H2>
              <LineChart height={270} label="Value of the cards you hold now, week by week" series={[{ label: "Value", color: "#14161A", points: worth.points }]}
                base={paidLine} />
            </div>
          )}
        </div>
      )}

      {since?.movers.length > 0 && (
        <section className="moved">
          <H2 about="what moved" info={<>Only cards you had both times, in the same number, condition and version, with the same kind of price. Adding a card never counts as a gain.
            {since.doubted > 0 && ` ${since.doubted} moved too far to believe, so we left ${since.doubted === 1 ? "it" : "them"} out.`}</>}>What moved since {since.when}</H2>
          {since.movers.map((m) => (
            <Link className="mover" href={cardPath(m.q)} key={m.id}>
              <CardArt src={m.image} alt="" className="xs" />
              <span className="who"><b>{m.name}{m.qty > 1 ? ` ×${m.qty}` : ""}</b><span>{[m.number, m.set, m.version].filter(Boolean).join(" · ")}</span></span>
              <span className="fig"><Way tone={m.deltaPence < 0 ? "down" : "up"}>{m.deltaPence < 0 ? "−" : "+"}{gbp(Math.abs(m.deltaPence))}</Way><span>{gbp(m.wasPence)} to <b>{gbp(m.pence)}</b>{m.qty > 1 && " each"}</span><span>{m.source}</span></span>
            </Link>
          ))}
        </section>
      )}

      <AddCard label="Add a card you own" onPick={(c) => save([{ ...c, key: `${c.id}-${Date.now()}`, qty: 1, condition: "Unknown", costPence: null, ownPence: null }, ...holdings])} />
      <div className="keep" style={{ marginTop: 10 }}>
        <button type="button" className="btn ghost" onClick={() => file.current.click()}>Load a CSV</button><Info about="loading a CSV">A list saved from another app. It needs a Name column, and Number and Set make the match certain. Anything we can&rsquo;t be sure of is named for you to add by hand.</Info>
        {holdings.length > 0 && <button type="button" className="btn ghost" onClick={download}>Save as CSV</button>}
        <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={(e) => { load(e.target.files[0]); e.target.value = ""; }} />
      </div>
      {note && <p className="notice" role="status">{note}</p>}
      {state === "error" && <p className="caveat" style={{ marginTop: 10 }}>Some prices couldn&rsquo;t be read just now, so the totals may be short. Reload to try again.</p>}
      {list && !holdings.length && <div className="empty"><Note>Nothing here yet. Add a card above, or press I own this on any card.</Note></div>}

      {rows.length > 1 && <div className="boardhead" style={{ margin: "38px 0 8px" }}><h2>{t.cards} {t.cards === 1 ? "card" : "cards"}</h2><span className="seg">{[["value", "Value"], ["move", "Rising"], ["added", "Newest"]].map(([k, l]) => <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>)}</span></div>}
      {rows.length > 0 && <div className="board wide">
        {rows.map((h) => {
          const c = live.get(h.id);
          const v = unitValue(h, c);
          const gain = v.pence != null && h.costPence != null ? (v.pence - h.costPence) * h.qty : null;
          const box = (label, val, on, width = 74) => <label><span>{label}</span><input key={val ?? "none"} style={{ width }} inputMode="decimal" defaultValue={val == null ? "" : (val / 100).toString()} aria-label={`${label} for ${h.name}`} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} onBlur={(e) => { const n = e.target.value.trim() ? parse(e.target.value) : null; if (n !== val) on(n); }} /></label>;
          return (
            <div className="keeprow" key={h.key}>
              <Link href={cardPath(h.q)} className="keepcard"><CardArt src={h.image || c?.image} alt={h.name} className="xs" /><span className="who"><b>{h.name}{h.qty > 1 ? ` ×${h.qty}` : ""}</b><span>{[h.number, h.set, h.printing !== "plain" && labelOf(h.printing)].filter(Boolean).join(" · ")}</span></span></Link>
              <span className="fig"><b className="big">{v.pence == null ? (state === "loading" && !c ? "…" : "—") : money(v.pence * h.qty)}</b><span>{FROM[v.from]}{v.band && `, ${conditionName(v.band).toLowerCase()}`}{gain != null && <> · <span className="pct" data-tone={tone(gain)}>{gain < 0 ? "−" : "+"}{money(Math.abs(gain))}</span></>}</span>{v.unadjusted && <span>not adjusted for wear</span>}</span>
              <span className="keeptools">
                {(c?.versions?.length > 1 || h.printing !== "plain") && <label><span>Version</span><select value={h.printing} aria-label={`Version of ${h.name}`} onChange={(e) => edit(h.key, { printing: e.target.value })}>
                  {PRINTINGS.filter(([k]) => k === h.printing || k === "plain" || c?.versions?.some((x) => x.printing === k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>}
                <label><span>Qty</span><input key={h.qty} style={{ width: 48 }} inputMode="numeric" defaultValue={h.qty} aria-label={`Quantity of ${h.name}`} onBlur={(e) => { const n = Math.min(9999, Math.max(1, parseInt(e.target.value, 10) || 1)); if (n !== h.qty) edit(h.key, { qty: n }); else e.target.value = h.qty; }} /></label>
                <label><span>Condition</span><select value={h.condition} onChange={(e) => edit(h.key, { condition: e.target.value, said: true })}>{CONDITIONS.map((x) => <option key={x} value={x}>{conditionLabel(x)}</option>)}</select></label>
                {box("Paid £", h.costPence, (n) => edit(h.key, { costPence: n }))}
                {box("Worth £", h.ownPence, (n) => edit(h.key, { ownPence: n || null }))}
                <button type="button" className="link quiet" onClick={() => save(holdings.filter((x) => x.key !== h.key))}>Remove</button>
              </span>
            </div>
          );
        })}
      </div>}
    </div></div>
    </main>
  );
}
