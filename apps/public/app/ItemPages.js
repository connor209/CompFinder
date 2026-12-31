import { cache } from "react";
import Link from "next/link";
import { CardArt } from "./ui";
import { MarketTabs } from "./market/parts";
import { Pct } from "./Pct";
import { Note, PageHead } from "./Brand";
import { ERAS, eraByKey } from "@/lib/eras";
import SealedEras from "./SealedEras";
import { LANES } from "@/lib/market/facts";
import { longDate, money } from "@/lib/market/format";
import { LANGS, SEALED_TYPES, itemPath, loadFacets, loadItems, loadSealedEras } from "@/lib/market/items";
import { siteUrl } from "@/lib/indexing";

/**
 * Sealed product and Japanese cards: the two lists, and the pieces the item
 * page shares with them. The prices are Cardmarket's European averages, never
 * UK sales, and every page says so.
 */
export const SEALED_TYPE = {
  "elite-trainer-box": "Elite Trainer Box", "booster-box": "Booster box", "booster-bundle": "Booster bundle", booster: "Booster pack",
  blister: "Blister", tin: "Tin", "box-set": "Boxed set", deck: "Deck", other: "Sealed product"
};
const LISTS = {
  sealed: {
    path: "/sealed", where: { kind: "sealed" }, title: "Sealed Pokémon prices",
    metaTitle: "Sealed Pokémon prices: booster boxes, ETBs and tins",
    description: "What sealed Pokémon boxes, packs and tins go for, with pictures. European averages from Cardmarket in pounds, updated every morning.",
    lead: "European averages, not UK sold prices.",
    count: "sealed products", none: "Nothing sealed matches that.", example: "Such as 151"
  },
  japanese: {
    path: "/japanese", where: { kind: "card", lang: "ja" }, title: "Japanese Pokémon card prices",
    metaTitle: "Japanese Pokémon card prices, searched in English",
    description: "Look up Japanese Pokémon cards by their English name. Pictures and prices for every set, from Cardmarket’s European averages in pounds.",
    lead: "Search by the English name. European averages, not UK sold prices.",
    count: "Japanese cards", none: "No Japanese cards match that.", example: "Such as Pikachu"
  }
};
const FILTERS = ["q", "type", "era", "lang", "set", "min", "max", "sort", "page"];
const ORDERS = [["value", "Most expensive"], ["cheap", "Cheapest"], ["up", "Rising, 30 days"], ["new", "Newest"]];
const SIZE = 48;

const one = (p, k) => String((Array.isArray(p[k]) ? p[k][0] : p[k]) || "").trim();
const pounds = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 1e6 ? Math.round(n * 100) : null; };

/** The plain list is a page for search engines. A filtered one leads to it. */
/** Read once for the page and its metadata. */
const facetsOnce = cache(loadFacets);

export async function listMetadata(which, searchParams) {
  const p = (await searchParams) || {};
  const { path, metaTitle: title, description } = LISTS[which];
  // A page still waiting for its figures says "not ready", which isn't one for the index.
  const plain = !FILTERS.some((k) => one(p, k)) && !!(await facetsOnce());
  return {
    title, description, openGraph: { title, description, type: "website", url: `${siteUrl()}${path}` }, twitter: { card: "summary", title, description },
    ...(plain ? { alternates: { canonical: path } } : { robots: { index: false, follow: true } })
  };
}

/** A box is photographed on white and isn't card shaped, so it is never cropped. */
export function ItemArt({ item, big }) {
  const boxed = item.kind === "sealed";
  return <CardArt src={item.image} alt={item.name} big={big} noun={boxed ? "" : undefined} className={boxed ? "product" : ""} />;
}

const inName = (it) => it.set && it.name.toLowerCase().includes(it.set.toLowerCase());

export function ItemShelf({ items }) {
  return (
    <div className="gallery">
      {items.map((it) => (
        <Link className="shelf" href={itemPath(it)} key={it.id} prefetch={false}>
          <span className="stand"><ItemArt item={it} /></span>
          <b className="amount">{money(it.pence)}</b>
          <b>{it.name}</b>
          {it.kind === "sealed"
            ? <span>{[it.lang !== "en" && LANGS[it.lang], !inName(it) && it.set].filter(Boolean).join(", ")}</span>
            : <span>{[it.number, it.set].filter(Boolean).join(", ")}</span>}
          {it.month != null && <span><Pct value={it.month} /> in 30 days</span>}
        </Link>
      ))}
    </div>
  );
}

function SetPicker({ sets, value }) {
  const groups = [...Object.values(LANES).map((l) => [l.key, l.label]).reverse(), [null, "Other"]]
    .map(([key, label]) => [label, sets.filter((s) => (LANES[s.lane] ? s.lane : null) === key).sort((a, b) => String(b.released || "").localeCompare(String(a.released || "")))]);
  return (
    <label>Set
      <select name="set" defaultValue={value}>
        <option value="">All sets</option>
        {value && !sets.some((s) => s.slug === value) && <option value={value}>{value.replace(/-/g, " ")}</option>}
        {groups.filter(([, list]) => list.length).map(([label, list]) => (
          <optgroup key={label} label={label}>{list.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</optgroup>
        ))}
      </select>
    </label>
  );
}

export async function ItemList({ which, searchParams }) {
  const list = LISTS[which];
  const sealed = which === "sealed";
  const p = (await searchParams) || {};
  const pick = (k, allowed) => (Object.hasOwn(allowed, one(p, k)) ? one(p, k) : "");
  const f = {
    q: one(p, "q").slice(0, 60),
    type: sealed ? pick("type", SEALED_TYPES) : "",
    era: sealed && eraByKey(one(p, "era")) ? one(p, "era") : "",
    lang: sealed ? pick("lang", LANGS) : "",
    set: /^[a-z0-9-]{1,80}$/.test(one(p, "set")) ? one(p, "set") : "",
    min: sealed || !pounds(one(p, "min")) ? "" : one(p, "min"),
    max: sealed || !pounds(one(p, "max")) ? "" : one(p, "max"),
    sort: ORDERS.some(([k]) => k === one(p, "sort")) ? one(p, "sort") : "value"
  };
  const page = Math.min(1000, Math.max(1, parseInt(one(p, "page"), 10) || 1));
  const [res, facets, moved] = await Promise.all([
    loadItems({ ...list.where, ...(f.lang && { lang: f.lang }), q: f.q, set: f.set, era: f.era, sealedType: f.type, min: pounds(f.min), max: pounds(f.max), sort: f.sort, page, size: SIZE }),
    facetsOnce(),
    sealed ? loadSealedEras() : null
  ]);
  const sets = (facets?.sets || []).filter((s) => s.kind === list.where.kind && (sealed || s.lang === "ja"));
  const href = (n) => {
    const q = new URLSearchParams(Object.entries({ ...f, sort: f.sort === "value" ? "" : f.sort, page: n > 1 ? n : "" }).filter(([, v]) => v !== ""));
    return q.size ? `${list.path}?${q}` : list.path;
  };
  const setName = f.set && (sets.find((s) => s.slug === f.set)?.name || f.set.replace(/-/g, " "));
  const pages = res ? Math.ceil(res.total / SIZE) : 0;
  return (
    <main>
      <PageHead title={list.title} info={
        <>
          <span>Prices are Cardmarket&rsquo;s averages {sealed ? "for unopened product" : "for Japanese cards, all conditions together"}, turned into pounds.{res?.rows?.[0]?.asOf && ` Data to ${longDate(res.rows[0].asOf)}.`} They aren&rsquo;t advice.</span>
          <span>Pictures come from TCGplayer and TCGdex.</span>
        </>}>{list.lead}</PageHead>
      <div className="sheet"><div className="screen">
        <MarketTabs on={list.path} />
        {/* Above the list, until somebody is looking for something in it. */}
        {moved && !f.q && !f.set && page === 1 && <SealedEras data={moved} era={f.era} />}
        <form className={`panel filters${sealed ? " six" : ""}`} action={list.path}>
          <label>Name<input name="q" defaultValue={f.q} placeholder={list.example} /></label>
          {sealed ? (
            <>
              <label>Era<select name="era" defaultValue={f.era}><option value="">All eras</option>{ERAS.map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}</select></label>
              <label>Type<select name="type" defaultValue={f.type}><option value="">All types</option>{Object.entries(SEALED_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
              <label>Language<select name="lang" defaultValue={f.lang}><option value="">Any</option>{Object.entries(LANGS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            </>
          ) : (
            <>
              <SetPicker sets={sets} value={f.set} />
              <label>From £<input name="min" inputMode="decimal" defaultValue={f.min} placeholder="0" /></label>
              <label>To £<input name="max" inputMode="decimal" defaultValue={f.max} placeholder="Any" /></label>
            </>
          )}
          <label>Order<select name="sort" defaultValue={f.sort}>{ORDERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {sealed && f.set && <input type="hidden" name="set" value={f.set} />}
          <button className="btn">Show</button>
        </form>
        {sealed && f.set && <p className="body listcount">Only {setName}. <Link className="link" href={list.path}>Show every set</Link></p>}
        {res && !res.rows.length && page > 1 ? <Note>There&rsquo;s nothing on this page. <Link className="link" href={href(1)}>Go to the first one</Link></Note>
          : !res ? <Note>These prices aren&rsquo;t ready yet. Until then you can <Link className="link" href="/">price any English card</Link>.</Note>
          : !res.rows.length ? <Note>{list.none} <Link className="link" href={list.path}>Show everything</Link></Note> : (
            <>
              <p className="micro listcount">{res.total === 1 ? `1 ${list.count.slice(0, -1)}` : `${res.total.toLocaleString("en-GB")} ${list.count}`}</p>
              <ItemShelf items={res.rows} />
              <div className="pager">
                {page > 1 ? <Link className="btn ghost" href={href(page - 1)}>Back</Link> : <span />}
                <span className="micro">Page {page} of {pages}</span>
                {page < pages ? <Link className="btn ghost" href={href(page + 1)}>Next</Link> : <span />}
              </div>
            </>
          )}
      </div></div>
    </main>
  );
}
