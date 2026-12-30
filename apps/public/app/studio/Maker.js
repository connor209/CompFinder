"use client";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CARD_TYPES, LANGS, SEALED_TYPES } from "@/lib/market/items-shared";
import { money, pctText } from "@/lib/market/format";
import { COUNT, IDEA_COUNTS, fillBudget, mixed, wordsFor, wordsForFormat } from "@/lib/studio/ideas";
import { BASES, FORMATS, FROM, MAX_ITEMS, PER_PAGE, SHAPES, SHAPE_LABELS, UNDER, codeFor, exact, itemPrice, pagesOf, problems, totalOf, worthItem } from "@/lib/studio/post";
import { byPrice as sorted, dearestFirst, lookAll, namesOf } from "@/lib/studio/lookups";
import { readTray, switchTray, writeTray } from "@/lib/studio/tray";
import { price } from "@/lib/use-card";
import { pricesFrom, rangeOf } from "@/lib/studio/evidence";
import { searchOf, versionLabel, versionOf } from "@/lib/studio/versions";
import { lotText } from "@/lib/studio/worth";
import { DEFAULT_SOLD_WINDOW } from "@/lib/windows";
import { CardArt } from "../ui";
import { Evidence, SaveSales, readSales } from "./Evidence";
import { Lot, WorthRow } from "./WorthRow";
import { Outbox } from "./words";

const DRAFT = "lc-studio-draft";
const EMPTY = { format: "grid", from: "high", budget: 5000, title: "", subtitle: "", basis: "guide", source: "", items: [], per: 15, dark: false, rank: true, qr: true, tilt: true, under: "auto", code: "", feedAt: "", rest: null, restPence: null, buying: true };
const FILTER = { kind: "card", lang: "en", set: "", name: "", lane: "", artist: "", cardType: "", rarity: "", sealedType: "", min: "", max: "", sort: "value" };
// "Dearest on eBay UK": Cardmarket suggests this many more than are wanted, and eBay's prices pick.
const SPARE = 10;
const byEbay = (f, format) => f.sort === "ebay" && f.kind === "card" && f.lang === "en" && !["swing", "budget", "worth"].includes(format);
const priceOf = (x, basis) => (basis === "guide" ? x.pence : x[basis]) || null;
const forInput = (iso) => { if (!iso) return ""; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== "" && v != null)).toString();

export default function Maker({ facets, eras, ideas, open, fromTray }) {
  // A saved post keeps the prices it went out with; its guide prices are re-read below.
  const [post, setPost] = useState(() => (open ? { ...EMPTY, ...open, items: open.items.map((x) => ({ ...x, ...(open.format === "worth" ? {} : { [open.basis]: x.pence }), looked: open.basis, salesPsa10: open.basis === "psa10" ? x.sales : null })) } : EMPTY));
  const [replacing, setReplacing] = useState(open?.code || null);
  const [saved, setSaved] = useState(null);
  const [said, setSaid] = useState("");
  const [f, setF] = useState(FILTER);
  const [count, setCount] = useState(15);
  const [q, setQ] = useState("");
  const [found, setFound] = useState(null);
  const [busy, setBusy] = useState("");
  const [checking, setChecking] = useState(null);
  const loaded = useRef(false);
  const top = useRef(null);
  const typing = useRef(null);

  const change = useCallback((patch) => { setSaved(null); setPost((p) => ({ ...p, ...(typeof patch === "function" ? patch(p) : patch) })); }, []);
  const ask = useCallback(async (params) => {
    const r = await fetch(`/api/studio/items?${qs(params)}`).then((x) => x.json()).catch(() => ({ error: "Can't reach the site. Check your connection." }));
    if (!r.ok) { setSaid(r.error); return null; }
    return r;
  }, []);

  // Pick up where you left off, unless a saved post or the tray was asked for.
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    switchTray(true);
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch { /* start clean */ }
    const base = open ? post : draft?.items ? { ...EMPTY, ...draft } : EMPTY;
    if (!open && draft?.replacing) setReplacing(draft.replacing);
    const tray = fromTray ? readTray() : [];
    const ids = [...new Set([...base.items.map((x) => x.id), ...tray])].slice(0, MAX_ITEMS);
    if (!open) setPost(base);
    if (!ids.length) return;
    ask({ ids: ids.join(",") }).then((r) => {
      if (!r) return;
      // Laid over whatever is on the post by now, which may have moved on while this loaded.
      const now = new Map(r.rows.map((x) => [x.id, x]));
      setPost((p) => {
        const items = p.items.map((w) => { const x = now.get(w.id); return !x ? (ids.includes(w.id) ? { ...w, gone: true } : w) : { ...w, ...x, name: w.name || x.name, sold: w.sold, psa10: w.psa10, typed: w.typed, sales: w.sales, salesPsa10: w.salesPsa10, at: w.at, looked: w.looked, listed: x.lowPence != null, gone: false }; });
        const has = new Set(items.map((x) => x.id));
        return { ...p, items: [...items, ...tray.filter((id) => now.has(id) && !has.has(id)).map((id) => now.get(id))].slice(0, MAX_ITEMS) };
      });
      if (tray.length) { writeTray([]); setSaid(`${tray.length} added from your tray`); }
    });
  }, [ask, fromTray, open, post]);
  useEffect(() => { if (loaded.current && !open) { try { localStorage.setItem(DRAFT, JSON.stringify({ ...post, replacing })); } catch { /* private browsing */ } } }, [post, open, replacing]);

  // Search as you type.
  useEffect(() => {
    const words = q.trim();
    if (words.length < 2) { setFound(null); return undefined; }
    let on = true;
    const t = setTimeout(async () => { const r = await ask({ q: words, size: 24 }); if (on && r) setFound(r); }, 220);
    return () => { on = false; clearTimeout(t); };
  }, [q, ask]);

  const have = useMemo(() => new Set(post.items.map((x) => x.id)), [post.items]);
  const add = (x) => change((p) => (p.items.length >= MAX_ITEMS || p.items.some((y) => y.id === x.id) ? {} : { items: [...p.items, x] }));
  const drop = (id) => change((p) => ({ items: p.items.filter((x) => x.id !== id) }));
  const edit = (id, patch) => change((p) => ({ items: p.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  const move = (i, by) => change((p) => { const items = [...p.items]; const [x] = items.splice(i, 1); items.splice(i + by, 0, x); return { items }; });
  const byPrice = () => change((p) => ({ items: sorted(p.items, p.basis) }));

  // What the list is about, kept so changing the kind of post can reword it.
  const about = useRef({ title: "", subtitle: "" });
  const unmixed = useRef([]);
  const setKind = (format, budget = post.budget) => {
    const worth = format === "worth", left = post.format === "worth" && !worth;
    const before = unmixed.current, key = (list) => list.map((x) => x.id).join();
    if (format === "guess" && post.format !== "guess") unmixed.current = post.items;
    change((p) => {
      const was = wordsForFormat(p.format, about.current, p), now = wordsForFormat(format, about.current, { items: p.items, budget });
      // A guess is mixed up. Leaving it puts the list back as it was, if it is still the same list.
      let items = p.items;
      if (format === "guess" && p.format !== "guess") items = mixed(p.items);
      else if (format !== "guess" && p.format === "guess" && key(mixed(before)) === key(p.items)) items = before.map((x) => p.items.find((y) => y.id === x.id));
      // Only words nobody has touched are changed for you.
      return { format, budget, items, ...(format === "swing" ? { basis: "guide" } : {}), ...(worth && p.format !== "worth" ? { basis: "sold", per: 6, feedAt: "" } : left ? { per: 15 } : {}), ...(!p.title || p.title === was.title ? { title: now.title } : {}), ...(!p.subtitle || p.subtitle === was.subtitle ? { subtitle: now.subtitle } : {}) };
    });
  };
  const { max: holds, needs } = FORMATS[post.format];
  const swing = post.format === "swing", worth = post.format === "worth", canEbay = byEbay({ ...f, sort: "ebay" }, post.format);
  // Old prices for "Then and now", asked for once a card.
  const wantOld = swing ? post.items.slice(0, holds).filter((x) => x.swings === undefined).map((x) => x.id).join(",") : "";
  useEffect(() => {
    if (!wantOld) return;
    ask({ swings: wantOld }).then((r) => { if (r) setPost((p) => ({ ...p, items: p.items.map((x) => (r.swings[x.id] === undefined ? x : { ...x, swings: r.swings[x.id] })) })); });
  }, [wantOld, ask]);

  // One card's UK sold and PSA 10 prices, as the post keeps them. One a price
  // build looked up this week is already here, and free.
  const lookOne = async (x) => {
    if (x.ebay && versionOf(x) === "plain") return x.ebay;
    const res = await price(searchOf(x), true, DEFAULT_SOLD_WINDOW);
    return { looked: "both", at: new Date().toISOString().slice(0, 10), ...pricesFrom(x, res.comps || []) };
  };

  const fill = async (wanted, want, words, under) => {
    const n = needs || Math.min(want, holds), spend = post.format === "budget", ebay = byEbay(wanted, post.format);
    const filter = wanted.sort === "ebay" ? { ...wanted, sort: "value" } : wanted;
    if (spend && !post.budget) { setSaid("Say how much there is to spend first."); return; }
    setBusy("fill"); setSaid("");
    let got = spend ? await fillBudget(ask, filter, post.budget, n) : (await ask({ ...filter, size: swing ? holds : ebay ? n + SPARE : n }))?.rows;
    let none = [], failed = [];
    if (ebay && got?.length) {
      // Stopped part way changes nothing: half a list looked up is not a ranking. What was looked up is kept for the day, so another go is free.
      stop.current = false;
      const list = got.filter((x) => x.q);
      const r = await lookAll(list, lookOne, { stopped: () => stop.current, onStep: (i, x) => setBusy(`Looking up ${i} of ${list.length}: ${x.name}`) });
      if (r.stopped) { setBusy(""); setSaid("Stopped, and the post is as it was."); return; }
      if (r.gaveUp) { setBusy(""); setSaid(`Three cards in a row failed, so it stopped: ${r.error} The post is as it was. Press the button again later to carry on.`); return; }
      const all = r.got.map(({ x, look: l }) => ({ ...x, ...l }));
      failed = r.failed;
      none = all.filter((x) => !x.sold);
      got = all.filter((x) => x.sold).sort((a, b) => b.sold - a.sold).slice(0, n);
      if (!got.length) { setBusy(""); setSaid("None of those has enough eBay UK sales for a price."); return; }
    }
    if (swing && got?.length) {
      // Only cards with an old price to show, and one that has really moved.
      const old = (await ask({ swings: got.map((x) => x.id).join(",") }))?.swings, from = filter.sort === "up" ? "low" : "high";
      got = old && got.map((x) => ({ ...x, swings: old[x.id] })).filter((x) => x.swings && Math.abs(x.pence / x.swings[from].pence - 1) >= 0.05).slice(0, n);
    }
    setBusy("");
    if (!got) return;
    if (!got.length) { setSaid(spend ? "Nothing matches that for the money. Loosen a filter, or spend more." : "Nothing matches that. Loosen a filter."); return; }
    setReplacing(null);
    about.current = { title: words.title, subtitle: got.length < want ? words.subtitle.replace(String(want), String(got.length)) : words.subtitle };
    change({ items: post.format === "guess" ? mixed(got) : got, basis: ebay ? "sold" : "guide", source: "", feedAt: "", ...wordsForFormat(post.format, about.current, { items: got, budget: post.budget }), code: "", under: under || "auto", from: filter.sort === "up" ? "low" : "high", ...(swing && filter.sort === "up" ? { subtitle: "Lowest price in 120 days against today" } : {}) });
    const left = [failed.length && `eBay didn’t answer for ${namesOf(failed)}, so the list may be missing ${failed.length === 1 ? "it" : "them"}. Fill the post again before you share it; the rest are free today.`, none.length && `Left out, with too few eBay UK sales for a price: ${namesOf(none)}.`].filter(Boolean);
    if (left.length) setSaid(left.join(" "));
    if (window.matchMedia("(max-width: 899px)").matches) top.current?.scrollIntoView({ behavior: "smooth" });
  };
  const useIdea = (i) => { setF({ ...FILTER, ...i.filter }); setCount(IDEA_COUNTS[post.format]); fill({ ...FILTER, ...i.filter }, IDEA_COUNTS[post.format], { ...i, subtitle: i.subtitle.replace(String(COUNT), String(IDEA_COUNTS[post.format])) }, i.under); };
  const useFilter = (e) => { e.preventDefault(); fill(f, count, wordsFor(f, facets, count), /up|down/.test(f.sort) ? "month" : null); };
  const pick = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value, ...(k === "kind" ? { set: "", cardType: "", sealedType: "", artist: "", rarity: "" } : k === "lang" ? { set: "" } : {}) }));

  // UK sold prices, one card at a time. The answer is shared with the site's
  // own card pages, so a card looked up today costs nothing.
  const english = post.items.filter((x) => x.kind === "card" && x.lang === "en" && x.q);
  const wantSold = post.basis === "sold" || post.basis === "psa10";
  const unlooked = wantSold ? english.filter((x) => x.looked !== "both" && x.looked !== post.basis && !(worth && worthItem(x).own)) : [];
  useEffect(() => {
    if (unlooked.some((x) => x.ebay && versionOf(x) === "plain")) setPost((p) => {
      const items = p.items.map((x) => (x.ebay && versionOf(x) === "plain" && x.looked !== "both" && x.looked !== p.basis ? { ...x, ...x.ebay } : x));
      return { ...p, items: p.format === "grid" && dearestFirst(p.items, p.basis) ? sorted(items, p.basis) : items };
    });
  }, [unlooked]);
  // A price we already held comes without its range. The sales behind it were kept, so reading one off them is free.
  const unranged = worth ? english.filter((x) => x.sold && x.saleLow === undefined) : [], wantRange = unranged.map((x) => `${x.id}:${versionOf(x)}`).join();
  useEffect(() => {
    if (!wantRange) return;
    readSales(unranged, "sold").then((r) => {
      const got = new Map(unranged.map((x) => [`${x.id}:${versionOf(x)}`, rangeOf((r.sales?.[x.id]?.used || []).map((s) => s.pence))]));
      setPost((p) => ({ ...p, items: p.items.map((x) => { const g = got.get(`${x.id}:${versionOf(x)}`); return g && x.saleLow === undefined ? { ...x, ...g } : x; }) }));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantRange]);
  const stop = useRef(false);
  const lookUp = async () => {
    stop.current = false;
    setSaid("");
    // A list numbered dearest first has to stay that way once its prices change.
    const ranked = post.format === "grid" && dearestFirst(post.items, post.basis), was = post.items.map((x) => x.id).join(), basis = post.basis;
    const r = await lookAll(unlooked, lookOne, { stopped: () => stop.current, onGot: (x, l) => edit(x.id, l), onStep: (i, x) => setBusy(`Looking up ${i} of ${unlooked.length}: ${x.name}`) });
    if (ranked) change((p) => (p.basis === basis && p.items.map((x) => x.id).join() === was ? { items: sorted(p.items, basis) } : {}));
    if (r.failed.length) setSaid(r.gaveUp ? `Three cards in a row failed, so it stopped: ${r.error}` : `eBay didn’t answer for ${namesOf(r.failed)}. The rest are done. Try ${r.failed.length === 1 ? "it" : "them"} again in a few minutes, or take ${r.failed.length === 1 ? "it" : "them"} off.`);
    setBusy("");
  };
  useEffect(() => () => { stop.current = true; }, []);

  const wire = useMemo(() => ({
    ...post, code: post.code || codeFor(post), feedAt: post.feedAt || null,
    items: post.items.map((x) => ({ id: x.id, name: x.name, sold: x.sold, psa10: x.psa10, typed: x.typed, at: x.at, sales: post.basis === "psa10" ? x.salesPsa10 : x.sales, ...(worth ? { ...worthItem(x), sold: x.sold } : {}) }))
  }), [post, worth]);
  const shown = useMemo(() => ({ ...post, items: post.items.map((x) => ({ ...x, listed: x.listed ?? x.lowPence != null, pence: priceOf(x, post.basis), ...(post.format === "swing" ? { then: x.swings === undefined ? undefined : x.swings?.[post.from] || null } : {}), sales: post.basis === "psa10" ? x.salesPsa10 : post.basis === "sold" ? x.sales : null, ...(worth ? worthItem(x) : {}) })) }), [post, worth]);
  const { stop: blockers, look } = problems(shown);
  // A card nobody has looked up yet isn't one with no price: the button says so instead.
  const toFix = unlooked.length ? blockers.filter((t) => !t.startsWith(`No ${BASES[post.basis].label} price`)) : blockers;

  const save = async (replace) => {
    setBusy("save"); setSaid("");
    const r = await fetch("/api/studio/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ post: replace || !replacing ? wire : { ...wire, feedAt: null }, replace }) }).then((x) => x.json()).catch(() => ({ error: "Can't reach the site. Check your connection." }));
    setBusy("");
    if (!r.ok) { setSaid(r.error); return; }
    if (!replace) setPost((p) => ({ ...p, feedAt: r.post.feedAt || "" }));
    setSaved({ ...r.post, updatedAt: new Date().toISOString() });
    setReplacing(r.post.code);
    setPost((p) => ({ ...p, code: r.post.code }));
  };
  const fresh = () => { stop.current = true; about.current = { title: "", subtitle: "" }; setReplacing(null); setSaved(null); setPost(EMPTY); setSaid(""); };

  const sets = facets.sets.filter((s) => s.kind === f.kind && (!f.lang || s.lang === f.lang)).sort((a, b) => String(b.released || "").localeCompare(String(a.released || "")));
  return (
    <div className="maker" data-empty={!post.items.length || undefined}>
      <section className="mk-kind">
        <h2>Kind of post</h2>
        <span className="seg" role="group" aria-label="Kind of post">{Object.entries(FORMATS).map(([k, x]) => <button key={k} type="button" aria-pressed={k === post.format} onClick={() => setKind(k)}>{x.label}</button>)}</span>
        <p className="micro">{FORMATS[post.format].hint}</p>
        {post.format === "budget" && <Spend value={post.budget} onChange={(n) => setKind("budget", n)} />}
      </section>
      <div className="mk-find">
        {!worth && <><section>
          <h2>Today&rsquo;s ideas</h2>
          <div className="pills">{ideas.map((i) => <button type="button" key={i.key} className="link" disabled={!!busy} onClick={() => useIdea(i)}>{i.label}</button>)}</div>
        </section>

        <section>
          <h2>Or build a list</h2>
          <form className="filters" onSubmit={useFilter}>
            <label>What<select value={f.kind} onChange={pick("kind")}><option value="card">Cards</option><option value="sealed">Sealed</option></select></label>
            <label>Language<select value={f.lang} onChange={pick("lang")}>{Object.entries(LANGS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label>{f.kind === "sealed" ? "Name has" : "Pokémon or name"}<input value={f.name} onChange={pick("name")} placeholder={f.kind === "sealed" ? "151" : "Gengar"} /></label>
            <label>Set<select value={f.set} onChange={pick("set")}><option value="">Any set</option>{sets.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select></label>
            {f.kind === "sealed" ? (
              <label>Type<select value={f.sealedType} onChange={pick("sealedType")}><option value="">Any type</option>{Object.entries(SEALED_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            ) : (
              <>
                <label>Kind of card<select value={f.cardType} onChange={pick("cardType")}><option value="">Any kind</option>{Object.entries(CARD_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                {f.lang === "en" && <label>Artist<select value={f.artist} onChange={pick("artist")}><option value="">Any artist</option>{facets.artists.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select></label>}
                {f.lang === "en" && <label>Rarity<select value={f.rarity} onChange={pick("rarity")}><option value="">Any rarity</option>{facets.rarities.map((r) => <option key={r}>{r}</option>)}</select></label>}
              </>
            )}
            <label>Era<select value={f.lane} onChange={pick("lane")}><option value="">Any era</option>{eras.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}</select></label>
            <label>Order<select value={f.sort === "ebay" && !canEbay ? "value" : f.sort} onChange={pick("sort")}><option value="value">Most expensive on Cardmarket</option>{canEbay && <option value="ebay">Most expensive on eBay UK</option>}<option value="cheap">Cheapest</option><option value="up">Biggest rises</option><option value="down">Biggest falls</option><option value="new">Newest</option></select></label>
            <label>From £<input inputMode="decimal" value={f.min} onChange={pick("min")} placeholder="0" /></label>
            <label>To £<input inputMode="decimal" value={f.max} onChange={pick("max")} placeholder="Any" /></label>
            {!needs && <label>How many<select value={count} onChange={(e) => setCount(Number(e.target.value))}>{[1, 2, 4, 6, 8, 9, 10, 12, 15, 30, 45, 60].filter((n) => (n > 2 || n === count) && (n <= holds || n === count)).map((n) => <option key={n}>{n}</option>)}</select></label>}
            <button className="btn" disabled={!!busy}>{busy === "fill" ? "Filling…" : post.items.length ? "Replace the post with this" : "Fill the post"}</button>
            {byEbay(f, post.format) && <p className="micro full">{busy.startsWith("Looking") ? <>{busy} <button type="button" className="link" onClick={() => { stop.current = true; }}>Stop</button></> : `Cardmarket suggests ${(needs || Math.min(count, holds)) + SPARE} cards and eBay UK sold prices pick the ${needs || Math.min(count, holds)}. Uses up to ${(needs || Math.min(count, holds)) + SPARE} of the month’s eBay lookups; any a price build looked up this week are free.`}</p>}
          </form>
        </section></>}

        <section>
          <h2>{worth ? "Which cards are they?" : "Add one by one"}</h2>
          <div className="searchfield"><input ref={typing} value={q} onChange={(e) => setQ(e.target.value)} placeholder={worth ? "Misty's Seadra gym" : "Name, number or set, any language"} aria-label="Find something to add" autoComplete="off" /></div>
          {found && (
            <div className="found">
              {!found.rows.length && <p className="micro">Nothing called that. Japanese cards are listed under their English names.</p>}
              {found.rows.map((x) => (
                <button type="button" key={x.id} className="foundrow" aria-pressed={have.has(x.id)} onClick={() => { if (have.has(x.id)) { drop(x.id); return; } add(x); if (worth) { setQ(""); typing.current?.focus(); } }}>
                  <CardArt src={x.image} alt="" className={`mini${x.kind === "sealed" ? " product" : ""}`} />
                  <span className="who"><b>{x.name}</b><span>{[x.number, x.set, x.lang !== "en" && LANGS[x.lang]].filter(Boolean).join(", ")}</span></span>
                  {!worth && <b>{money(x.pence)}</b>}<span className="tick">{have.has(x.id) ? "Added" : "Add"}</span>
                </button>
              ))}
              {found.total > found.rows.length && <p className="micro">{found.total - found.rows.length} more. Add another word.</p>}
            </div>
          )}
          {worth && <p className="micro" style={{ marginTop: 8 }}>Part of the name and the number is quickest: &ldquo;cinderace 36&rdquo;. Check the picture, then choose the version on the card itself.</p>}
          {!worth && <p className="micro" style={{ marginTop: 8 }}>You can also press &ldquo;Add to a post&rdquo; on any card, sealed product or list as you look round the site. They wait in a tray until you come back here.</p>}
        </section>
      </div>

      <div className="mk-post" ref={top}>
        {!saved && <Preview wire={wire} ready={post.items.length > 0} pages={pagesOf(shown).length} />}

        {post.items.length > 0 && (
          <>
            <section className="keep">
              {replacing ? (
                <><button type="button" className="btn" disabled={!!busy || blockers.length > 0} onClick={() => save(replacing)}>{busy === "save" ? "Saving…" : "Save changes"}</button>
                  <button type="button" className="btn ghost" disabled={!!busy || blockers.length > 0} onClick={() => save(null)}>Save as a new post</button></>
              ) : <button type="button" className="btn" disabled={!!busy || blockers.length > 0} onClick={() => save(null)}>{busy === "save" ? "Saving…" : "Save and get the pictures"}</button>}
              <button type="button" className="link quiet" onClick={fresh}>Start again</button>
            </section>
            {!replacing && <p className="micro">This is a preview. The web address on it doesn&rsquo;t work until you save, so don&rsquo;t post a screenshot of it.</p>}
            {wantSold && (
              <div className="notice">
                {busy.startsWith("Looking") ? <>{busy} <button type="button" className="link" onClick={() => { stop.current = true; }}>Stop</button></>
                  : unlooked.length ? <><p style={{ margin: "0 0 10px" }}>{unlooked.length} card{unlooked.length === 1 ? "" : "s"} to look up on eBay before you can save. Uses up to {unlooked.length} of the month&rsquo;s eBay lookups; any searched on the site today are free. A price build looks cards up for you.</p><button type="button" className="btn" onClick={lookUp}>Look up {unlooked.length}</button></>
                  : "All looked up."}
                {post.items.length > english.length && <p className="micro">UK sold prices only work for English cards.</p>}
              </div>
            )}
            {replacing && !saved && post.basis === "guide" && <p className="micro">Saving puts today&rsquo;s prices on it. Any picture you have already posted keeps the old ones.</p>}
            {post.items.length > holds && <button type="button" className="link" onClick={() => change((p) => ({ items: p.items.slice(0, holds) }))}>Keep just the first{holds > 1 ? ` ${holds}` : ""}</button>}
            {[...toFix, ...look].map((t, i) => <p key={t} className="caveat" data-tone={i < toFix.length ? undefined : "info"}>{t}</p>)}
          </>
        )}
        {said && <p className="caveat" role="alert">{said}</p>}
        {saved && <section className="panel"><h2>Ready to post</h2><Outbox post={saved} site="https://www.lastcomp.co.uk" /></section>}

        <section className="panel">
          <h2>Words and look</h2>
          <div className="filters">
            <label className="full">Title<input value={post.title} maxLength={60} onChange={(e) => change({ title: e.target.value })} /></label>
            <label className="full">Line under it<input value={post.subtitle} maxLength={90} onChange={(e) => change({ subtitle: e.target.value })} /></label>
            <label className="full">Web address: lastcomp.co.uk/p/<input value={post.code || ""} placeholder={codeFor(post) || "gengar"} disabled={!!replacing} onChange={(e) => change({ code: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 32) })} /></label>
            {!swing && !worth && <label>Prices<select value={post.basis} onChange={(e) => { const basis = e.target.value; change((p) => ({ basis, items: p.format === "grid" && dearestFirst(p.items, p.basis) ? sorted(p.items, basis) : p.items })); }}>{Object.entries(BASES).map(([k, b]) => <option key={k} value={k}>{b.label}</option>)}</select></label>}
            {swing && <label>Compare today with<select value={post.from} onChange={(e) => change((p) => ({ from: e.target.value, subtitle: p.subtitle.replace(/^(Highest|Lowest)(?= price in 120 days)/, e.target.value === "low" ? "Lowest" : "Highest") }))}>{Object.entries(FROM).map(([k, l]) => <option key={k} value={k}>{l} in 120 days</option>)}</select></label>}
            {!swing && !worth && <label>Under the name<select value={post.under} onChange={(e) => change({ under: e.target.value })}>{Object.entries(UNDER).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>}
            {!needs && !swing && <label>{worth ? "On the picture" : "On each picture"}<select value={post.per} onChange={(e) => change({ per: Number(e.target.value) })}>{PER_PAGE.map((n) => <option key={n} value={n}>Up to {n}</option>)}</select></label>}
            <label>Colour<select value={post.dark ? "dark" : "light"} onChange={(e) => change({ dark: e.target.value === "dark" })}><option value="light">White</option><option value="dark">Black</option></select></label>
            {post.basis === "typed" && <label className="full">Where the prices came from<input value={post.source} maxLength={60} placeholder="PSA 10 auction results, December 2026" onChange={(e) => change({ source: e.target.value })} /></label>}
            {!worth && <label className="full">Give it to your scheduler at<input type="datetime-local" value={forInput(post.feedAt)} onChange={(e) => change({ feedAt: e.target.value ? new Date(e.target.value).toISOString() : "" })} /></label>}
          </div>
          <div className="checks">
            {[["grid", "guess"].includes(post.format) && ["rank", "Numbered"], ["tilt", "Tilted cards"], ["qr", "QR code"]].filter(Boolean).map(([k, l]) => <label key={k}><input type="checkbox" checked={post[k]} onChange={(e) => change({ [k]: e.target.checked })} />{l}</label>)}
          </div>
        </section>

        {post.items.length > 0 && (
          <section className="panel">
            <div className="boardhead"><h2>On it <em>{post.items.length}{post.format === "budget" && `, ${exact(totalOf(shown))} in all`}{worth && shown.items.some((x) => x.pence) && `, ${lotText(shown)}`}</em></h2>{!worth && <button type="button" className="link" onClick={byPrice}>Sort by price</button>}</div>
            {worth && <Lot post={post} change={change} />}
            {wantSold && english.some((x) => x[post.basis]) && <SaveSales items={english.filter((x) => x[post.basis])} basis={post.basis} name={post.code || codeFor(post)} />}
            {post.items.map((x, i) => (
              <Fragment key={x.id}>
              <div className="mkrow">
                <span className="rank">{i + 1}</span>
                <CardArt src={x.image} alt="" className={`mini${x.kind === "sealed" ? " product" : ""}`} />
                <span className="who">
                  <input aria-label={`Name on the picture, ${x.name}`} value={x.name} maxLength={48} onChange={(e) => edit(x.id, { name: e.target.value })} />
                  <span>{[worth && versionLabel(x), x.number, x.set, x.lang !== "en" && LANGS[x.lang], !worth && x.month != null && `${pctText(x.month)} in 30 days`, swing && x.swings?.[post.from] && `${money(x.swings[post.from].pence)} at its ${post.from === "low" ? "lowest" : "highest"}`].filter(Boolean).join(", ")}</span>
                  {wantSold && x.q && (x.looked === "both" || x.looked === post.basis) && <button type="button" className="link seesales" aria-expanded={checking === x.id} onClick={() => setChecking(checking === x.id ? null : x.id)}>{checking === x.id ? "Hide the sales" : "See the sales"}</button>}
                </span>
                {post.basis === "typed" ? <label className="askbox sm">£<input inputMode="decimal" aria-label={`Price for ${x.name}`} defaultValue={x.typed ? (x.typed / 100).toFixed(2) : ""} onChange={(e) => { const n = Math.round(parseFloat(e.target.value.replace(/[^0-9.]/g, "")) * 100); edit(x.id, { typed: n > 0 ? n : null, at: new Date().toISOString().slice(0, 10) }); }} /></label>
                  : <b>{worth ? itemPrice(worthItem(x), post) : money(priceOf(x, post.basis))}</b>}
                <span className="mv">
                  {!worth && <><button type="button" aria-label={`Move ${x.name} up`} disabled={!i} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" aria-label={`Move ${x.name} down`} disabled={i === post.items.length - 1} onClick={() => move(i, 1)}>↓</button></>}
                  <button type="button" aria-label={`Take ${x.name} off`} onClick={() => drop(x.id)}>✕</button>
                </span>
              </div>
              {worth && <WorthRow x={x} busy={!!busy} edit={(patch) => edit(x.id, patch)} />}
              {checking === x.id && wantSold && <Evidence x={x} basis={post.basis} posted={x[post.basis] || null} onUse={(e) => edit(x.id, { ...(worth ? { saleLow: e.saleLow, saleHigh: e.saleHigh } : {}), [post.basis]: e.pence, [post.basis === "psa10" ? "salesPsa10" : "sales"]: e.used.length, at: e.at })} />}
              </Fragment>
            ))}
          </section>
        )}
        <p className="micro basis"><Link className="link" href="/links">lastcomp.co.uk/links</Link> shows your latest posts: that is the one to put in a bio.</p>
      </div>
    </div>
  );
}

/** The budget. Holds what is typed, so "12." can become "12.50", and follows a post that loads after it. */
function Spend({ value, onChange }) {
  const read = (v) => { const n = Math.round(parseFloat(v.replace(/[^0-9.]/g, "")) * 100); return n > 0 ? n : null; };
  const [typed, setTyped] = useState("");
  const shown = read(typed) === (value || null) ? typed : value ? String(value / 100) : "";
  return <label className="askbox sm">£<input inputMode="decimal" aria-label="How much there is to spend" value={shown} onChange={(e) => { setTyped(e.target.value); onChange(read(e.target.value)); }} /></label>;
}

/** Drawn by the same code as the saved picture, so what you see is what goes out. */
function Preview({ wire, ready, pages }) {
  const [shape, setShape] = useState("portrait");
  const [page, setPage] = useState(1);
  const [src, setSrc] = useState(null);
  const [state, setState] = useState("");
  const at = Math.min(page, pages);
  const key = JSON.stringify([wire.title, wire.subtitle, wire.basis, wire.source, wire.per, wire.dark, wire.rank, wire.qr, wire.tilt, wire.under, wire.code, wire.format, wire.budget, wire.from, wire.format === "budget" ? wire.items : pagesOf(wire)[at - 1], at, pages, shape]);
  const live = useRef(wire);
  live.current = wire;
  useEffect(() => {
    if (!ready) { setSrc(null); return undefined; }
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      setState("Drawing…");
      try {
        const res = await fetch("/api/studio/image", { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ post: live.current, shape, page: at }) });
        if (!res.ok) throw new Error((await res.json()).error);
        const url = URL.createObjectURL(await res.blob());
        setSrc((old) => { if (old) URL.revokeObjectURL(old); return url; });
        setState("");
      } catch (err) { if (err.name !== "AbortError") setState(err.message || "That picture wouldn't draw."); }
    }, 450);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [key, ready, shape, at]);
  const [w, h] = SHAPES[shape];
  return (
    <div className="preview">
      <div className="boardhead">
        <span className="seg" role="group" aria-label="Shape">{Object.keys(SHAPES).map((s) => <button key={s} type="button" aria-pressed={s === shape} onClick={() => setShape(s)}>{SHAPE_LABELS[s]}</button>)}</span>
        {pages > 1 && <span className="mv"><button type="button" aria-label="Previous picture" disabled={at < 2} onClick={() => setPage(at - 1)}>←</button>{at} of {pages}<button type="button" aria-label="Next picture" disabled={at >= pages} onClick={() => setPage(at + 1)}>→</button></span>}
      </div>
      <div className="stage" style={{ aspectRatio: `${w} / ${h}`, maxWidth: shape === "story" ? 420 : shape === "landscape" ? 760 : 600 }} data-busy={!!state || undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="How the post will look" /> : <p>{ready ? "Drawing…" : "Tap one of today’s ideas, or build a list. Your picture appears here."}</p>}
      </div>
      <p className="micro" role="status">{state}</p>
    </div>
  );
}
