import Link from "next/link";
import { snapshot } from "../market/cached";
import { DAY_NAMES, SLOTS, WEEK, buildPost } from "@/lib/market/posts";
import { LANES } from "@/lib/market/facts";
import { loadFacets } from "@/lib/market/items";
import { longDate } from "@/lib/market/format";
import { signedIn, studioReady } from "@/lib/studio/gate";
import { ideasFor } from "@/lib/studio/ideas";
import { isCode } from "@/lib/studio/post";
import { listPosts, readPost } from "@/lib/studio/store";
import { articlePath, isLive, listArticles } from "@/lib/articles";
import { fullDate } from "@/lib/upcoming";
import { siteUrl } from "@/lib/indexing";
import { PageHead } from "../Brand";
import PostCard from "./PostCard";
import Login from "./Login";
import Maker from "./Maker";
import Saved from "./Saved";
import Builds from "./Builds";
import { loadBuilds } from "@/lib/studio/builds-store";
import Pictures from "./Pictures";
import { loadPictures } from "@/lib/studio/pictures-store";

/** Where posts are made. Ours only, behind a password, and not for the index. */
export const dynamic = "force-dynamic";
export const metadata = { title: "Studio", robots: { index: false, follow: false } };

const TABS = [["", "Make a post"], ["saved", "Saved posts"], ["daily", "Daily posts"], ["builds", "Price builds"], ["pictures", "Pictures"], ["articles", "Articles"]];

export default async function Studio({ searchParams }) {
  const ready = studioReady();
  if (!ready || !(await signedIn())) {
    return (
      <main>
        <PageHead title="Studio">{ready ? "Where our posts are made." : "The Studio is switched off until STUDIO_PASSWORD (eight characters or more) is set on this site in Vercel."}</PageHead>
        <div className="sheet"><div className="screen">{ready && <Login />}</div></div>
      </main>
    );
  }
  const p = (await searchParams) || {};
  const view = TABS.some(([k]) => k === p.view) ? p.view : "";
  const today = new Date().toISOString().slice(0, 10);
  let body;
  if (view === "saved") {
    body = <Saved posts={await listPosts(48)} site={siteUrl()} />;
  } else if (view === "builds") {
    body = <Builds first={await loadBuilds()} />;
  } else if (view === "pictures") {
    body = <Pictures first={await loadPictures()} />;
  } else if (view === "articles") {
    body = <Articles />;
  } else if (view === "daily") {
    body = await daily(p.day);
  } else {
    const [facets, open] = await Promise.all([loadFacets(), isCode(p.edit) ? readPost(p.edit) : null]);
    body = facets ? <Maker key={p.edit || "new"} facets={facets} eras={Object.values(LANES).map(({ key, label }) => ({ key, label }))} ideas={ideasFor(today, facets)} open={open} fromTray={p.tray === "1"} />
      : <p className="says">The card list isn&rsquo;t ready. Run migration 053, then the &ldquo;Build the market pages&rdquo; job. After that it fills itself every morning.</p>;
  }
  return (
    <main>
      <PageHead title="Studio" />
      <div className="sheet"><div className="screen">
        <div className="subtabs">{TABS.map(([k, l]) => <Link key={k} href={k ? `/studio?view=${k}` : "/studio"} aria-current={k === view ? "page" : undefined}>{l}</Link>)}</div>
        {body}
      </div></div>
    </main>
  );
}

/** Every article and what it is waiting for. The only way to a draft: nothing on the site links to one. */
function Articles() {
  const states = (a) => isLive(a) ? "Live" : a.by && a.approved ? `Goes up by itself on ${fullDate(a.date)}`
    : `Draft for ${fullDate(a.date)}. Still needs ${[!a.by && "a writer’s name", !a.approved && "approval"].filter(Boolean).join(" and ")}`;
  return listArticles({ drafts: true }).map((a) => (
    <article className="artrow" key={a.slug}>
      <h2><Link href={articlePath(a)}>{a.title}</Link></h2>
      <p>{a.standfirst}</p>
      <p className="micro"><b>{states(a)}</b></p>
    </article>
  ));
}

async function daily(day) {
  const s = await snapshot();
  if (!s) return <p className="says">Today&rsquo;s figures aren&rsquo;t ready yet. They are rebuilt every morning.</p>;
  const now = new Date().getUTCDay();
  const on = /^[0-6]$/.test(day || "") ? Number(day) : now;
  return (
    <>
      <p className="body" style={{ marginBottom: 14 }}>{DAY_NAMES[on]}&rsquo;s three, made for you from the figures to {longDate(s.asOf)}. {on !== now && "A preview: the numbers will have moved by then."}</p>
      <div className="subtabs">{[1, 2, 3, 4, 5, 6, 0].map((d) => <Link key={d} href={`/studio?view=daily&day=${d}`} aria-current={d === on ? "page" : undefined}>{DAY_NAMES[d].slice(0, 3)}</Link>)}</div>
      <div className="postgrid">
        {WEEK[on].map((kind, i) => {
          const post = buildPost(s, kind);
          return post ? <PostCard key={kind} slot={SLOTS[i]} post={post} />
            : <div className="panel" key={kind}><span className="eyebrow">{SLOTS[i]}</span><p className="body">Skip this one: fewer than three cards made the &ldquo;{kind}&rdquo; list today.</p></div>;
        })}
      </div>
      <p className="micro basis">A scheduler such as Buffer can post these from <a className="link" href="/posts.xml">/posts.xml</a>; each appears there at its time, along with any saved post you gave a time to. None carries an eBay link. If you add one, start the post with &ldquo;Ad&rdquo;.</p>
    </>
  );
}
