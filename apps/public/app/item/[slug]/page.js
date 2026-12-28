import { cache } from "react";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ebaySearchUrl } from "@compfinder/core/marketplace.js";
import { relFor } from "@compfinder/core/epn.js";
import { ItemArt, ItemShelf, SEALED_TYPE } from "../../ItemPages";
import LineChart from "../../LineChart";
import { Pct } from "../../Pct";
import { AdNote, Note, PageHead } from "../../Brand";
import { Crumb } from "../../ui";
import { pokemonLinks } from "../../pokemon/cached";
import { cardCustomId } from "@/lib/epn-tag";
import { longDate, money } from "@/lib/market/format";
import { loadFacets, SEALED_TYPES, itemPath, itemSearch, loadItems, loadItemsById } from "@/lib/market/items";
import { pokemonOn, pokemonPath } from "@/lib/market/pokemon";
import { loadHistory } from "@/lib/market/read";

/**
 * One sealed product or Japanese card. The price is Cardmarket's European
 * average: there is no UK sold price for these, and this page never spends a
 * search trying to find one.
 */
export const dynamic = "force-dynamic";

/** The item, undefined when there isn't one, null when the table can't be read. */
const getItem = cache(async (slug) => {
  const id = Number(/^(\d{1,12})(?:-|$)/.exec(slug)?.[1]);
  if (!id) return undefined;
  const rows = await loadItemsById([id]);
  // The menus are saved last, so without them the first fill hasn't finished.
  return rows && (rows[0] || ((await loadFacets()) ? undefined : null));
});

export async function generateMetadata({ params }) {
  const it = await getItem((await params).slug);
  // Thousands of thin pages, so none is for the index yet.
  const robots = { index: false, follow: true };
  if (!it) return { title: "Price", robots };
  const title = `${[it.name, it.number].filter(Boolean).join(" ")} price`;
  const description = `${it.kind === "sealed" ? "Unopened" : "The Japanese card"}, averaging ${money(it.pence)} on Cardmarket in Europe. Not a UK sold price.`;
  return { title, description, robots, openGraph: { title, description, type: "website" }, twitter: { card: "summary", title, description } };
}

const plural = (type) => {
  const label = type !== "other" && SEALED_TYPES[type];
  if (!label) return "sealed product";
  return label.startsWith("Elite") ? label : label[0].toLowerCase() + label.slice(1);
};

/** Six more from the same set, or of the same type when the set is too small. */
async function moreLike(it) {
  const base = { kind: it.kind, lang: it.lang, withPicture: true, size: 7 };
  const others = async (more) => ((await loadItems({ ...base, ...more }))?.rows || []).filter((r) => r.id !== it.id).slice(0, 6);
  const sealed = it.kind === "sealed";
  if (it.setSlug) {
    const items = await others({ set: it.setSlug });
    if (items.length >= 3) return { items, title: `More from ${it.set}`, all: `/${sealed ? "sealed" : "japanese"}?set=${it.setSlug}` };
  }
  return sealed
    ? { items: await others({ sealedType: it.sealedType }), title: `More ${plural(it.sealedType)}`, all: it.sealedType ? `/sealed?type=${it.sealedType}` : "/sealed" }
    : { items: await others({}), title: "More Japanese cards", all: "/japanese" };
}

export default async function ItemPage({ params }) {
  const it = await getItem((await params).slug);
  if (it === undefined) notFound();
  if (it === null) {
    return (
      <main>
        <PageHead title="Not ready yet" />
        <div className="sheet"><div className="screen"><Note>These prices aren&rsquo;t ready yet. They are rebuilt every morning. In the meantime you can <Link className="link" href="/">price any English card</Link>.</Note></div></div>
      </main>
    );
  }
  // An English card has a page of its own, with UK sales on it.
  if (!itemPath(it).startsWith("/item/")) permanentRedirect(itemPath(it));

  const sealed = it.kind === "sealed";
  const [history, more, pokemon] = await Promise.all([
    loadHistory(it.id).catch((err) => { console.error("item history:", err?.message); return null; }),
    moreLike(it),
    sealed ? [] : pokemonLinks(pokemonOn(it.name, it.cardType))
  ]);
  const points = (history?.points || []).map((p) => ({ date: p.date, value: p.pence }));
  const customId = cardCustomId("item-buy", { set: it.set, number: it.number });
  const soldId = cardCustomId("item-sold", { set: it.set, number: it.number });
  const search = itemSearch(it);
  const rel = relFor("https://www.ebay.co.uk/", "noopener noreferrer");
  const facts = [
    sealed && (SEALED_TYPE[it.sealedType] || SEALED_TYPE.other),
    it.lang === "ja" && (sealed ? "Japanese" : "Japanese card"),
    it.set && it.setSlug ? <Link href={`/${sealed ? "sealed" : "japanese"}?set=${it.setSlug}`}>{it.set}</Link> : it.set,
    it.number, it.rarity !== "None" && it.rarity
  ].filter(Boolean);

  return (
    <main className="cardpage itempage">
      <Crumb back={sealed ? "/sealed" : "/japanese"} label={sealed ? "Sealed" : "Japanese cards"} />
      <div className="screen">
        <div className="cd-left">
          <div className="cd-pic"><ItemArt item={it} big /></div>
          <div className="cd-buy">
            <AdNote>It never changes the price.</AdNote>
            <a className="cta" href={ebaySearchUrl(search, { sold: false, customId })} target="_blank" rel={rel}>See it on eBay</a>
            <a className="link" href={ebaySearchUrl(search, { sold: true, customId: soldId })} target="_blank" rel={rel}>See what they sold for</a>
          </div>
        </div>
        <div className="cd-right">
          <header className="cd-head">
            <h1>{it.name}</h1>
            <p>{facts.map((fact, i) => <span key={i}>{i > 0 && ", "}{fact}</span>)}</p>
            {(it.released || it.artist) && <p>{[it.released && `${it.released > it.asOf ? "Out on" : "Released"} ${longDate(it.released)}`, it.artist && `Illustrated by ${it.artist}`].filter(Boolean).join(". ")}</p>}
          </header>
          <section className="cd-price">
            <div className="price">
              <div>
                <p className="price-l">Cardmarket&rsquo;s European average</p>
                <b className="block">{money(it.pence)}</b>
              </div>
              <div className="price-r">
                <p>{it.lowPence != null ? <>Cheapest listed there <b>{money(it.lowPence)}</b></> : "None listed there right now"}</p>
                {it.week != null && <p><Pct value={it.week} /> in 7 days</p>}
                {it.month != null && <p><Pct value={it.month} /> in 30 days</p>}
              </div>
            </div>
            <p className="caveat" data-tone="info">
              {sealed ? "For unopened ones" : "For all copies, every condition together"}, turned into pounds, to {longDate(it.asOf)}. This isn&rsquo;t
              a UK sold price. We don&rsquo;t have those for {sealed ? "sealed product" : "Japanese cards"} yet, so check what they sold for on eBay before you buy or sell.
            </p>
          </section>
          <div className="cd-rest">
            {points.length > 1 && (
              <section className="guide">
                <h2>Where the price has been</h2>
                <LineChart height={190} label="Cardmarket's European average over time" series={[{ label: "European average", color: "#14161A", points }]} />
              </section>
            )}
            {more.items.length > 0 && (
              <section>
                <div className="boardhead"><h2>{more.title}</h2><Link className="link" href={more.all}>See all</Link></div>
                <ItemShelf items={more.items} />
              </section>
            )}
            {pokemon.length > 0 && <p className="body">{pokemon.map((s) => <Link className="link next" key={s.slug} href={pokemonPath(s.slug)}>Every {s.name} card</Link>)}</p>}
          </div>
        </div>
      </div>
    </main>
  );
}
