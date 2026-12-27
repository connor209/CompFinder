import Link from "next/link";
import { snapshot } from "../cached";
import { Basis, MarketTabs, NotYet, Pct } from "../parts";
import { CardArt } from "../../ui";
import { money } from "@/lib/market/format";
import { PageHead } from "../../Brand";

export const revalidate = 600;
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
      <PageHead title="Artists">{s.artists.length} illustrators with eight or more English cards worth over about £3. The move is their typical card over 30 days.</PageHead>
      <div className="sheet"><div className="screen">
      <MarketTabs on="/market/artists" />
      <div className="gallery">
        {s.artists.map((a) => (
          <Link className="shelf" key={a.slug} href={`/artist/${a.slug}`}>
            <span className="stand fan">{a.top.slice(0, 3).map((c) => <CardArt key={c.id} src={c.image} alt={c.name} />)}</span>
            <b>{a.name}</b>
            <span>{a.cards} cards, {money(a.totalPence)} together</span>
            <span><Pct value={a.month} /> in 30 days</span>
          </Link>
        ))}
      </div>
      <Basis s={s} />
    </div></div>
    </main>
  );
}
