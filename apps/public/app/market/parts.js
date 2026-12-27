import Link from "next/link";
import { CardArt } from "../ui";
import LineChart from "../LineChart";
import { MaggieSays, PageHead } from "../Maggie";
import { LANES } from "@/lib/market/facts";
import { cardPath, longDate, money, pctText, tone } from "@/lib/market/format";

export const LANE_COLOR = { vintage: "#C98500", "mid-era": "#B8327F", modern: "#2E62C9" };

/** Never colour on its own: the arrow says which way. */
function Arrow({ down }) {
  return <svg viewBox="0 0 14 14" aria-hidden="true"><path d={down ? "M7 13 1 2h12z" : "M7 1l6 11H1z"} /></svg>;
}

export function Pct({ value, plain }) {
  const t = plain ? "flat" : tone(value);
  return <span className="pct" data-tone={t}>{t !== "flat" && <Arrow down={t === "down"} />}{pctText(value)}</span>;
}

/** One card on a board. `doubt` leaves the colour off a move we don't believe. */
export function Mover({ row, rank, note, doubt }) {
  return (
    <Link className="mover" href={cardPath(row.q)}>
      {rank != null && <span className="rank">{rank}</span>}
      <CardArt src={row.image} alt={row.name} className="xs" />
      <span className="who"><b>{row.name}</b><span>{[row.number, row.set].filter(Boolean).join(" · ")}</span>{note && <span className="why">{note}</span>}</span>
      <span className="fig"><Pct value={row.pct} plain={doubt} /><span>{row.wasPence != null && <>{money(row.wasPence)} → </>}<b>{money(row.pence)}</b></span></span>
    </Link>
  );
}

export function Board({ title, rows, empty, limit, more }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  return (
    <section className="panel board">
      <div className="boardhead"><h2>{title}</h2>{more && <Link className="link" href={more}>See all</Link>}</div>
      {shown.length ? shown.map((r, i) => <Mover key={r.id} row={r} rank={i + 1} />) : <p className="micro" style={{ padding: "8px 0 10px" }}>{empty || "Nothing moved enough to count."}</p>}
    </section>
  );
}

export function IndexChart({ index }) {
  const series = Object.values(LANES).filter((l) => index?.[l.key]).map((l) => ({
    label: l.label, color: LANE_COLOR[l.key], points: index[l.key].points.map((p) => ({ date: p.date, value: p.value }))
  }));
  if (!series.length) return null;
  return <LineChart series={series} format="index" label="How vintage, mid-era and modern cards have moved, each starting at 100" />;
}

/** A plain list of cards with their price and 30-day move. */
export function CardRows({ rows }) {
  return (
    <div className="panel board">
      {rows.map((r) => (
        <Link className="mover" href={cardPath(r.q)} key={r.id}>
          <CardArt src={r.image} alt={r.name} className="xs" />
          <span className="who"><b>{r.name}</b><span>{[r.number, r.set].filter(Boolean).join(" · ")}</span></span>
          <span className="fig"><b className="big">{money(r.pence)}</b><span>{r.month != null ? <><Pct value={r.month} /> 30 days</> : "no clear move"}</span></span>
        </Link>
      ))}
    </div>
  );
}

export function MarketTabs({ on }) {
  const tabs = [["/market", "Overview"], ["/market/vintage", "Vintage"], ["/market/mid-era", "Mid-era"], ["/market/modern", "Modern"], ["/market/sleepers", "Sleepers"], ["/market/artists", "Artists"], ["/market/cards", "All cards"]];
  return <div className="subtabs">{tabs.map(([href, l]) => <Link key={href} href={href} aria-current={href === on ? "page" : undefined}>{l}</Link>)}</div>;
}

export function Basis({ s }) {
  return (
    <p className="micro basis">
      Market figures are Cardmarket&rsquo;s European averages for English cards, all conditions together, turned into
      pounds at €1 = £{s.rate.toFixed(3)}. They show which way a card is going. For what one sells for in the UK, tap it.
      Data to {longDate(s.asOf)}. Past prices, not a prediction or advice.
    </p>
  );
}

export function NotYet({ title }) {
  return (
    <main>
      <PageHead title={title} />
      <div className="sheet"><div className="screen"><MaggieSays>Today&rsquo;s market figures aren&rsquo;t ready yet. They are rebuilt every morning. In the meantime you can <Link className="link" href="/">price any card</Link> or <Link className="link" href="/sets">browse the sets</Link>.</MaggieSays></div></div>
    </main>
  );
}
