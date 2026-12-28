import Link from "next/link";
import { CardRows, MarketTabs } from "../parts";
import { loadCards } from "@/lib/market/read";
import { LANES } from "@/lib/market/facts";
import { PageHead } from "../../Brand";

export const dynamic = "force-dynamic";
// A filter page has as many addresses as filters. It leads to the pages worth
// indexing; it isn't one.
export const metadata = { title: "Find Pokémon cards by era, price and movement", robots: { index: false, follow: true } };

const SIZE = 48;
const pounds = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 1e6 ? Math.round(n * 100) : null; };
const slug = (v) => (/^[a-z0-9-]{1,80}$/.test(v || "") ? v : null);

export default async function CardsPage({ searchParams }) {
  const p = (await searchParams) || {};
  const one = (k) => (Array.isArray(p[k]) ? p[k][0] : p[k]) || "";
  const f = { q: one("q").slice(0, 60), lane: LANES[one("lane")] ? one("lane") : "", artist: slug(one("artist")) || "", set: slug(one("set")) || "", min: one("min"), max: one("max"), sort: ["value", "cheap", "up", "down"].includes(one("sort")) ? one("sort") : "value" };
  const page = Math.min(200, Math.max(1, parseInt(one("page"), 10) || 1));
  const res = await loadCards({ ...f, min: pounds(f.min), max: pounds(f.max), page, size: SIZE });
  const href = (n) => `/market/cards?${new URLSearchParams(Object.entries({ ...f, page: n }).filter(([, v]) => v !== "" && v != null))}`;
  const words = (s) => s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <main>
      <PageHead title="All cards" />
      <div className="sheet"><div className="screen">
      <MarketTabs on="/market/cards" />
      <form className="panel filters" action="/market/cards">
        <label>Name<input name="q" defaultValue={f.q} placeholder="Any" /></label>
        <label>Era<select name="lane" defaultValue={f.lane}><option value="">All eras</option>{Object.values(LANES).map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}</select></label>
        <label>From £<input name="min" inputMode="decimal" defaultValue={f.min} placeholder="0" /></label>
        <label>To £<input name="max" inputMode="decimal" defaultValue={f.max} placeholder="Any" /></label>
        <label>Order<select name="sort" defaultValue={f.sort}><option value="value">Most expensive</option><option value="cheap">Cheapest</option><option value="up">Rising, 30 days</option><option value="down">Falling, 30 days</option></select></label>
        {f.artist && <input type="hidden" name="artist" value={f.artist} />}
        {f.set && <input type="hidden" name="set" value={f.set} />}
        <button className="btn">Show</button>
      </form>
      {(f.artist || f.set) && <p className="body" style={{ margin: "10px 0" }}>Only {words(f.artist || f.set)}. <Link className="link" href="/market/cards">Clear</Link></p>}
      {!res ? <p className="body">Card figures aren&rsquo;t ready yet. They are rebuilt every morning.</p>
        : !res.rows.length ? <p className="body">No cards match that.</p> : (
          <>
            <p className="micro" style={{ margin: "10px 0" }}>{res.total.toLocaleString("en-GB")} cards</p>
            <CardRows rows={res.rows} />
            <div className="pager">
              {page > 1 ? <Link className="btn ghost" href={href(page - 1)}>Back</Link> : <span />}
              <span className="micro">Page {page} of {Math.ceil(res.total / SIZE)}</span>
              {page * SIZE < res.total ? <Link className="btn ghost" href={href(page + 1)}>Next</Link> : <span />}
            </div>
          </>
        )}
    </div></div>
    </main>
  );
}
