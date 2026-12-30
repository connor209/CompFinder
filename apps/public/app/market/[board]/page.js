import { notFound } from "next/navigation";
import { snapshot } from "../cached";
import { Basis, Board, MarketTabs, Mover, NotYet } from "../parts";
import { LANES } from "@/lib/market/facts";
import { longDate, money } from "@/lib/market/format";
import { PageHead } from "../../Brand";

export const revalidate = 600;

const PAGES = {
  movers: { lane: "all", h: "Biggest movers", title: "Biggest Pokémon card price movers this week", post: "movers", p: "Every era together.", more: "Cards over £9 or so, with two printings of a Pokémon at most." },
  vintage: { lane: "vintage", h: "Vintage movers", title: "Vintage Pokémon card prices: Base Set to Skyridge", post: "vintage-up", p: "Wizards of the Coast cards, 1999 to 2003.", more: "Old cards sell in every condition, so more of their swings are noise and fewer make this page." },
  "mid-era": { lane: "mid-era", h: "Mid-era movers", title: "Mid-era Pokémon card prices: EX to XY", post: "mid-era-up", p: "EX Ruby & Sapphire in 2003 to XY Evolutions in 2016." },
  modern: { lane: "modern", h: "Modern movers", title: "Modern Pokémon card prices: Sun & Moon to now", post: "modern-up", p: "Sun & Moon in 2017 up to this month's set." },
  sleepers: { h: "Sleepers", title: "Pokémon sleeper cards: quiet climbers", post: "sleepers", p: "Cards that have climbed steadily for three months.", more: "Up at every step, without ever jumping enough to make a movers list. It's what has happened, not a tip." }
};

export function generateStaticParams() { return []; }

export async function generateMetadata({ params }) {
  const { board } = await params;
  const page = PAGES[board];
  if (!page) return { title: "Not found" };
  const s = await snapshot();
  const images = s ? [{ url: `/post/${s.asOf}/${page.post}/landscape`, width: 1200, height: 675, alt: page.title }] : undefined;
  return { title: page.title, description: page.p, alternates: { canonical: `/market/${board}` }, ...(s ? {} : { robots: { index: false, follow: true } }),
    openGraph: { title: page.title, description: page.p, images }, twitter: { card: images ? "summary_large_image" : "summary", images: images?.map((i) => i.url) } };
}

export default async function BoardPage({ params }) {
  const { board } = await params;
  const page = PAGES[board];
  if (!page) notFound();
  const s = await snapshot();
  if (!s) return <NotYet title={page.h} />;
  const b = page.lane && s.boards[page.lane];
  return (
    <main>
      <PageHead title={page.h} info={page.more}>{page.p} Data to {longDate(s.asOf)}.</PageHead>
      <div className="sheet"><div className="screen">
      <MarketTabs on={`/market/${board}`} />
      {b ? (
        <>
          <div className="cols">
            <Board title="Up, 7 days" rows={b.week.up} />
            <Board title="Down, 7 days" rows={b.week.down} />
          </div>
          <div className="cols">
            <Board title="Up, 30 days" rows={b.month.up} />
            <Board title="Down, 30 days" rows={b.month.down} />
          </div>
        </>
      ) : (
        <section className="panel board">
          {s.sleepers.length ? s.sleepers.map((r, i) => <Mover key={r.id} row={r} rank={i + 1} note={`3 months: ${r.steps.map(money).join(" → ")}`} />)
            : <p className="micro" style={{ padding: 10 }}>No card has climbed steadily enough.</p>}
        </section>
      )}
      <Basis s={s} />
    </div></div>
    </main>
  );
}
