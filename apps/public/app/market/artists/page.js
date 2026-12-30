import Link from "next/link";
import { snapshot } from "../cached";
import { Basis, MarketTabs, NotYet, Pct } from "../parts";
import { CardArt } from "../../ui";
import { money } from "@/lib/market/format";
import { PageHead } from "../../Brand";

export const revalidate = 600;
/** With pictures. All 143 made a page of 3.2MB. */
const SHOWN = 24;
const flat = (v) => v != null && Math.abs(v) < 0.005;
const title = "Pokémon card artists, by what their cards are worth";
const metadata = { title, description: "Every Pokémon card illustrator with cards worth tracking: what their cards add up to, and how they have moved this month.", alternates: { canonical: "/market/artists" } };
export async function generateMetadata() {
  return (await snapshot()) ? metadata : { title, robots: { index: false, follow: true } };
}

export default async function ArtistsPage() {
  const s = await snapshot();
  if (!s) return <NotYet title="Artists" />;
  return (
    <main>
      <PageHead title="Artists" info="Illustrators with eight or more English cards worth over about £3. The move is their typical card over 30 days.">{s.artists.length} illustrators, by what their cards are worth</PageHead>
      <div className="sheet"><div className="screen">
      <MarketTabs on="/market/artists" />
      <div className="gallery">
        {s.artists.slice(0, SHOWN).map((a) => (
          <Link className="shelf" key={a.slug} href={`/artist/${a.slug}`} prefetch={false}>
            <span className="stand fan">{a.top.slice(0, 3).map((c) => <CardArt key={c.id} src={c.image} alt={c.name} />)}</span>
            <b>{a.name}</b>
            <span>{a.cards} cards, {money(a.totalPence)} together</span>
            {a.month != null && <span>{flat(a.month) ? "Steady over 30 days" : <><Pct value={a.month} /> in 30 days</>}</span>}
          </Link>
        ))}
      </div>
      {s.artists.length > SHOWN && (
        <section className="setlist">
          <h2>And the rest</h2>
          <div className="pills">{s.artists.slice(SHOWN).map((a) => <Link className="pill" key={a.slug} href={`/artist/${a.slug}`} prefetch={false}><b>{a.name}</b><span>{money(a.totalPence)}</span></Link>)}</div>
        </section>
      )}
      <Basis s={s} />
    </div></div>
    </main>
  );
}
