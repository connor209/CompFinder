import Link from "next/link";
import { picturePath } from "@/lib/studio/post";
import { listPosts } from "@/lib/studio/store";
import { longDate } from "@/lib/market/format";
import { PageHead } from "../Brand";
import SearchField from "../SearchField";

/** The link in the bio: every recent post, in the order they went out, so a tap in an app finds the list. */
export const dynamic = "force-dynamic";
export const metadata = { title: "From our posts", description: "The Pokémon card price lists we've posted.", robots: { index: false, follow: true } };

export default async function Links() {
  // One waiting for its time isn't out yet.
  const posts = (await listPosts(30))?.filter((p) => !p.feedAt || Date.parse(p.feedAt) <= Date.now()).slice(0, 18);
  return (
    <main>
      <PageHead title="Seen it in a post?">Tap the picture for the full list.</PageHead>
      <div className="sheet"><div className="screen">
        {posts?.length ? (
          <div className="postwall">
            {posts.map((p, i) => (
              <Link key={p.code} href={`/p/${p.code}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={picturePath(p)} alt={[p.title, p.subtitle].filter(Boolean).join(". ")} width="1080" height="1350" loading={i < 4 ? "eager" : "lazy"} />
                <b>{p.title}</b><span>{longDate(p.asOf)}</span>
              </Link>
            ))}
          </div>
        ) : <p className="says">No posts yet. In the meantime, look up any card below.</p>}
        <section className="panel">
          <h2>Look up any card</h2>
          <p className="body" style={{ margin: "6px 0 14px" }}>What people in the UK have paid for it. Free, no account.</p>
          <SearchField home />
          <div className="keep"><Link className="link" href="/market">What moved this week</Link><Link className="link" href="/sets">Browse by set</Link></div>
        </section>
      </div></div>
    </main>
  );
}
