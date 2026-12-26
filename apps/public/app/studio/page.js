import { snapshot } from "../market/cached";
import { NotYet } from "../market/parts";
import { DAY_NAMES, SLOTS, WEEK, buildPost } from "@/lib/market/posts";
import { longDate } from "@/lib/market/format";
import PostCard from "./PostCard";

/** The content desk: today's posts, ready to save and paste. Nothing private on it, and not for the index. */
export const dynamic = "force-dynamic";
export const metadata = { title: "Studio", robots: { index: false, follow: false } };

export default async function Studio({ searchParams }) {
  const s = await snapshot();
  if (!s) return <NotYet title="Studio" />;
  const { day } = (await searchParams) || {};
  const now = new Date().getUTCDay();
  const on = /^[0-6]$/.test(day || "") ? Number(day) : now;
  return (
    <main className="wide"><div className="screen">
      <h1 className="hero-h" style={{ margin: 0 }}>Studio</h1>
      <p className="body" style={{ marginTop: 8 }}>{DAY_NAMES[on]}&rsquo;s posts, drawn from the figures to {longDate(s.asOf)}. Save the picture, copy the words. {on !== now && "This is a preview: the numbers will have moved by then."}</p>
      <div className="subtabs">{[1, 2, 3, 4, 5, 6, 0].map((d) => <a key={d} href={`/studio?day=${d}`} aria-current={d === on ? "page" : undefined}>{DAY_NAMES[d].slice(0, 3)}</a>)}</div>
      <div className="postgrid">
        {WEEK[on].map((kind, i) => {
          const post = buildPost(s, kind);
          return post ? <PostCard key={kind} slot={SLOTS[i]} post={post} />
            : <div className="panel pad13" key={kind}><span className="eyebrow">{SLOTS[i]}</span><p className="body">Skip this one: fewer than three cards made the &ldquo;{kind}&rdquo; list today.</p></div>;
        })}
      </div>
      <p className="micro basis">A scheduler can post these for you from <a className="link" href="/posts.xml">/posts.xml</a>; each appears there at its time. None carries an eBay link. If you add one, start the post with &ldquo;Ad&rdquo;.</p>
    </div></main>
  );
}
