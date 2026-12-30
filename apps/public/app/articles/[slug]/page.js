import { notFound } from "next/navigation";
import { Crumb } from "../../ui";
import { PageHead } from "../../Brand";
import { Block, Words } from "../parts";
import { articlePath, findArticle, isLive } from "@/lib/articles";
import { siteUrl } from "@/lib/indexing";
import { signedIn } from "@/lib/studio/gate";
import { fullDate } from "@/lib/upcoming";

/** One article. A draft is a 404 unless this device is signed in to the Studio. */
export const dynamic = "force-dynamic";
const read = async (params) => findArticle((await params).slug, { drafts: await signedIn() });
const changed = (a) => a.corrections.reduce((d, c) => (c.date > d ? c.date : d), a.date);

export async function generateMetadata({ params }) {
  const a = await read(params);
  if (!a) return { title: "Page not found" };
  const path = articlePath(a), image = { url: `${path}/share.png`, width: 1200, height: 630, alt: a.title };
  return {
    title: a.title, description: a.standfirst,
    ...(isLive(a) ? { alternates: { canonical: path } } : { robots: { index: false, follow: false } }),
    openGraph: { title: a.title, description: a.standfirst, url: path, siteName: "Last Comp", type: "article", publishedTime: a.date, images: [image] },
    twitter: { card: "summary_large_image", title: a.title, description: a.standfirst, images: [image.url] }
  };
}

export default async function ArticlePage({ params }) {
  const a = await read(params);
  if (!a) notFound();
  const live = isLive(a), site = siteUrl();
  const data = { "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.standfirst, datePublished: a.date, dateModified: changed(a),
    image: [`${site}${articlePath(a)}/share.png`], mainEntityOfPage: `${site}${articlePath(a)}`,
    author: { "@type": "Person", name: a.by }, publisher: { "@type": "Organization", name: "Last Comp", url: site } };
  return (
    <main>
      {live && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />}
      <Crumb back="/articles" label="All articles" />
      <PageHead title={a.title}>{a.standfirst}</PageHead>
      <div className="sheet narrow"><div className="screen">
        {!live && <p className="says">Draft. Only you can see this. {a.by && a.approved ? `It goes up on ${fullDate(a.date)}.` : "It needs a writer’s name and somebody to approve it before it can go up."}</p>}
        <article className="article">
          <p className="micro">{a.by && <>By {a.by} · </>}{fullDate(a.date)} · Prices from {fullDate(a.pricesFrom)}</p>
          {a.body.map((b, i) => <Block key={i} b={b} />)}
          <footer>
            <h2>Where the prices come from</h2>
            {a.notes.map((n) => <p key={n}><Words>{n}</Words></p>)}
            <p>We drafted this with help from AI{a.approved && <>, and {a.approved} checked it before it went up</>}.</p>
            {a.corrections.map((c) => <p key={c.date + c.says}><b>Corrected {fullDate(c.date)}:</b> {c.says}</p>)}
            <p>Spotted a mistake? Tell us at <a className="link" href="mailto:privacy@lastcomp.co.uk?subject=Article%20correction">privacy@lastcomp.co.uk</a> and we&rsquo;ll correct it here.</p>
          </footer>
        </article>
      </div></div>
    </main>
  );
}
