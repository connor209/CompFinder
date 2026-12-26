import Link from "next/link";
import { snapshot } from "../cached";
import { Basis, MarketTabs, NotYet, Pct } from "../parts";
import { CardArt } from "../../ui";
import { money } from "@/lib/market/format";

export const revalidate = 600;
const title = "Pokémon card artists, by what their cards are worth";
export const metadata = { title, description: "Every Pokémon card illustrator with cards worth tracking: what their cards add up to, and how they have moved this month.", alternates: { canonical: "/market/artists" } };

export default async function ArtistsPage() {
  const s = await snapshot();
  if (!s) return <NotYet title="Artists" />;
  return (
    <main className="wide"><div className="screen">
      <h1 className="hero-h" style={{ margin: 0 }}>Artists</h1>
      <p className="body" style={{ marginTop: 8 }}>{s.artists.length} illustrators with eight or more English cards worth over about £3. The move is their typical card over 30 days.</p>
      <MarketTabs on="/market/artists" />
      <div className="artistgrid">
        {s.artists.map((a) => (
          <Link className="panel artist" key={a.slug} href={`/artist/${a.slug}`}>
            <span className="fan">{a.top.slice(0, 3).map((c) => <CardArt key={c.id} src={c.image} alt={c.name} className="xs" />)}</span>
            <b>{a.name}</b>
            <span className="micro">{a.cards} cards · {money(a.totalPence)} together</span>
            <span><Pct value={a.month} /></span>
          </Link>
        ))}
      </div>
      <Basis s={s} />
    </div></main>
  );
}
