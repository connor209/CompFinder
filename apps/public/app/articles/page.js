import Link from "next/link";
import { PageHead } from "../Brand";
import { articlePath, isLive, listArticles } from "@/lib/articles";
import { signedIn } from "@/lib/studio/gate";
import { fullDate } from "@/lib/upcoming";

/** Every article. Drafts are here too for a device signed in to the Studio. */
export const dynamic = "force-dynamic";

export function generateMetadata() {
  return {
    title: "Articles about Pokémon card prices",
    description: "What to check, what sells and what doesn’t, from what Pokémon cards really sold for on eBay UK.",
    // An empty page isn't one for Google. Never a canonical and a noindex together.
    ...(listArticles().length ? { alternates: { canonical: "/articles" } } : { robots: { index: false, follow: true } })
  };
}

export default async function ArticlesPage() {
  const list = listArticles({ drafts: await signedIn() });
  return (
    <main>
      <PageHead title="Articles">Written from what cards really sold for in the UK.</PageHead>
      <div className="sheet narrow"><div className="screen">
        {list.length ? list.map((a) => (
          <article className="artrow" key={a.slug}>
            <h2><Link href={articlePath(a)}>{a.title}</Link></h2>
            <p>{a.standfirst}</p>
            <p className="micro">{fullDate(a.date)}{!isLive(a) && <b> · Draft, only you can see this</b>}</p>
          </article>
        )) : <p className="says">The first one is on its way.</p>}
      </div></div>
    </main>
  );
}
