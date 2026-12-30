import Link from "next/link";
import { formatOf, picturePath } from "@/lib/studio/post";
import { listPosts } from "@/lib/studio/store";
import { loadDaily } from "@/lib/social/daily";
import { cardPath, longDate } from "@/lib/market/format";
import { PageHead } from "../Brand";
import SearchField from "../SearchField";

/** The link in the bio: the daily posts from the last two days with their cards, then every recent Studio post. */
export const dynamic = "force-dynamic";
export const metadata = { title: "From our posts", description: "The Pokémon card price lists we've posted.", robots: { index: false, follow: true } };

export default async function Links() {
  // One waiting for its time isn't out yet.
  const [saved, daily] = await Promise.all([listPosts(30), loadDaily()]);
  // A pile we priced for somebody is for them, off the link we gave them.
  const posts = saved?.filter((p) => formatOf(p) !== "worth" && (!p.feedAt || Date.parse(p.feedAt) <= Date.now())).slice(0, 18);
  return (
    <main>
      <PageHead title="Seen it in a post?">Find the post, then tap a card for every sale behind its price.</PageHead>
      <div className="sheet"><div className="screen">
        {daily.length > 0 && (
          <section>
            <h2>The latest</h2>
            <div className="postwall daily">
              {daily.map((d) => (
                <div key={`${d.day}-${d.slot}`}>
                  <Link href={cardPath(d.cards[0].q)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={d.picture} alt="" width="1080" height={d.tall ? 1920 : 1350} loading="lazy" />
                    <b>{d.title}</b><span>{longDate(d.day)}</span>
                  </Link>
                  <ul>{d.cards.map((c) => <li key={c.q}><Link className="link" href={cardPath(c.q)}>{c.name} {c.number}</Link></li>)}</ul>
                </div>
              ))}
            </div>
          </section>
        )}
        {daily.length > 0 && posts?.length > 0 && <h2 style={{ marginTop: 40 }}>Our lists</h2>}
        {posts?.length ? (
          <div className="postwall">
            {posts.map((p, i) => (
              <Link key={p.code} href={`/p/${p.code}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={picturePath(p)} alt={[p.title, p.subtitle].filter(Boolean).join(". ")} width="1080" height="1350" loading={i < 2 && !daily.length ? "eager" : "lazy"} />
                <b>{p.title}</b>{p.subtitle && <span>{p.subtitle}</span>}<span>{longDate(p.asOf)}</span>
              </Link>
            ))}
          </div>
        ) : daily.length ? null : <p className="says">No posts yet. In the meantime, look up any card below.</p>}
        <section className="panel">
          <h2>Look up any card</h2>
          <p className="body" style={{ margin: "6px 0 14px" }}>What it has sold for on eBay UK. Free, no account.</p>
          <SearchField home />
          <div className="keep"><Link className="link" href="/market">What moved this week</Link><Link className="link" href="/sets">Browse by set</Link></div>
        </section>
      </div></div>
    </main>
  );
}
