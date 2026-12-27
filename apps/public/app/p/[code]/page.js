import Link from "next/link";
import { notFound } from "next/navigation";
import { ebaySearchUrl } from "@compfinder/core/marketplace.js";
import { relFor } from "@compfinder/core/epn.js";
import { cardCustomId } from "@/lib/epn-tag";
import { readPost } from "@/lib/studio/store";
import { basisLine, exact, formatOf, numbered, picturePath, priceText, totalOf, underLine } from "@/lib/studio/post";
import { itemPath, itemSearch, loadItemsById } from "@/lib/market/items";
import { longDate } from "@/lib/market/format";
import { siteUrl } from "@/lib/indexing";
import { CardArt } from "../../ui";
import { PageHead } from "../../Brand";
import SearchField from "../../SearchField";
import { TrayButton } from "../../PostTray";

/**
 * Where a post leads: lastcomp.co.uk/p/gengar. The same list, tappable, with
 * the price as it was posted and as it stands now.
 *
 * noindex: these are for people arriving from a post, and there will be one
 * for every list we ever publish.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const post = await readPost((await params).code);
  if (!post) return { title: "Not found", robots: { index: false, follow: true } };
  const description = [post.subtitle, `${basisLine(post)}, ${longDate(post.asOf)}.`].filter(Boolean).join(". ");
  const image = siteUrl() + picturePath(post, "landscape");
  return {
    title: post.title, description, robots: { index: false, follow: true },
    openGraph: { title: post.title, description, url: `/p/${post.code}`, images: [{ url: image, width: 1200, height: 675, alt: post.title }] },
    twitter: { card: "summary_large_image", title: post.title, description, images: [image] }
  };
}

export default async function PostPage({ params }) {
  const { code } = await params;
  const post = await readPost(code);
  if (!post) notFound();
  const now = new Map((await loadItemsById(post.items.map((x) => x.id)) || []).map((x) => [x.id, x]));
  const newest = [...now.values()].map((x) => x.asOf).sort().at(-1);
  // Only the guide moves daily. A UK sold figure was looked up for the post.
  const live = post.basis === "guide" && newest && newest > post.asOf;
  const format = formatOf(post), ranks = format === "grid" ? post.rank : numbered(post);
  const items = post.items.map((it) => ({ ...it, pence: live ? now.get(it.id)?.pence ?? it.pence : it.pence }));
  const posted = totalOf(post), today = totalOf({ items });
  return (
    <main>
      <PageHead title={post.title}>{post.subtitle}</PageHead>
      <div className="sheet"><div className="screen">
        <p className="micro">{format === "guess" && "Here are the answers. "}{live ? <>Prices to {longDate(newest)}. The post went out with {longDate(post.asOf)}&rsquo;s. </> : <>Prices from {longDate(post.asOf)}. </>}{basisLine(post)}. Tap a card for what it sells for{post.items.every((x) => x.kind === "card" && x.lang === "en") ? " on eBay UK" : ""}.</p>
        <p className="disclosure" style={{ maxWidth: "62ch" }}>&ldquo;Find on eBay&rdquo; is an affiliate link: we get a small cut if you buy. It never changes the price or the order of this list.</p>
        {format === "budget" && <p className="body"><b>{items.length === 1 ? "It comes" : `All ${items.length} come`} to {exact(today)}</b>{today !== posted && `, against ${exact(posted)} when we posted it`}.</p>}
        <div className="gallery">
          {items.map((it, i) => {
            const url = ebaySearchUrl(itemSearch(it), { sold: false, customId: cardCustomId("post-card", { set: post.code, number: it.number || String(it.id) }) });
            return (
              <div className="shelf-w" key={it.id}>
                <Link className="shelf" href={itemPath(it)}>
                  <span className="stand"><CardArt src={it.image} alt={it.name} className={it.kind === "sealed" ? "product" : ""} /></span>
                  <b className="amount">{priceText(it.pence, post)}</b>
                  <b>{ranks ? `${i + 1}. ` : ""}{it.name}</b>
                  {format === "swing" && it.then && <span>{underLine(it, post)}</span>}
                  <span>{[it.kind === "card" && it.number, it.set, it.lang === "ja" && "Japanese"].filter(Boolean).join(", ")}</span>
                </Link>
                <a className="link" href={url} target="_blank" rel={relFor(url, "noopener noreferrer")}>Find on eBay</a>
                <TrayButton id={it.id} className="link" />
              </div>
            );
          })}
        </div>
        <section className="panel">
          <h2>Got a card of your own?</h2>
          <p className="body" style={{ margin: "6px 0 14px" }}>Type its name and number to see what it has sold for on eBay UK. Free, no account.</p>
          <SearchField home />
          <div className="keep"><Link className="link" href="/market">What moved this week</Link><Link className="link" href="/links">More of our posts</Link></div>
        </section>
        <p className="micro basis">Past prices, not a prediction or advice.</p>
      </div></div>
    </main>
  );
}
