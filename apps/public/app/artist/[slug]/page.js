import Link from "next/link";
import { notFound } from "next/navigation";
import { snapshot } from "../../market/cached";
import { Basis, Board, CardRows, NotYet, Pct } from "../../market/parts";
import { loadCards } from "@/lib/market/read";
import { money } from "@/lib/market/format";

export const revalidate = 3600;
export function generateStaticParams() { return []; }

const find = async (params) => {
  const { slug } = await params;
  const s = await snapshot();
  return { slug, s, artist: s?.artists.find((a) => a.slug === slug) };
};

export async function generateMetadata({ params }) {
  const { slug, s, artist } = await find(params);
  if (!artist) return { title: "Artist", robots: { index: false, follow: true } };
  const title = `${artist.name} Pokémon cards: values and price moves`;
  const description = `${artist.cards} cards illustrated by ${artist.name}, dearest first. ${artist.top[0].name} from ${artist.top[0].set} leads at about ${money(artist.top[0].pence)}.`;
  const images = [{ url: `/post/${s.asOf}/artist-${slug}/landscape`, width: 1200, height: 675, alt: title }];
  return { title, description, alternates: { canonical: `/artist/${slug}` }, openGraph: { title, description, images }, twitter: { card: "summary_large_image", images: [images[0].url] } };
}

export default async function ArtistPage({ params }) {
  const { slug, s, artist } = await find(params);
  if (!s) return <NotYet title="Artist" />;
  if (!artist) notFound();
  const list = await loadCards({ artist: slug, size: 60 });
  return (
    <main className="wide"><div className="screen">
      <p className="micro"><Link className="link" href="/market/artists">← All artists</Link></p>
      <h1 className="hero-h" style={{ margin: "6px 0 0" }}>{artist.name}</h1>
      <div className="tiles">
        <div className="panel tile3"><span className="eyebrow">Cards we track</span><span className="figure md">{artist.cards}</span></div>
        <div className="panel tile3"><span className="eyebrow">Together</span><span className="figure md">{money(artist.totalPence)}</span></div>
        <div className="panel tile3"><span className="eyebrow">Typical card, 30 days</span><span className="figure md"><Pct value={artist.month} /></span></div>
      </div>
      {artist.mover && <Board title="Biggest riser, 30 days" rows={[artist.mover]} />}
      <h2 className="section-title" style={{ margin: "18px 0 8px" }}>Dearest first</h2>
      {list ? <CardRows rows={list.rows} /> : <Board title="Top cards" rows={artist.top} />}
      <p className="body" style={{ marginTop: 12 }}><Link className="link" href={`/market/cards?artist=${slug}`}>Filter {artist.name}&rsquo;s cards →</Link></p>
      <Basis s={s} />
    </div></main>
  );
}
