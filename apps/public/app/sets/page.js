import { eraByKey, eraOf, ERAS } from "@/lib/eras";
import { setsView } from "./sets-view";
import { fullDate } from "@/lib/upcoming";
import { CardArt } from "../ui";
import { PageHead } from "../Brand";
// gbp from lib/money, NOT from ui: ui.js is "use client", so calling one of
// its exports on the server throws at request time. This page did exactly
// that, and only once the cards had prices to format.
import { gbp } from "@/lib/money";
import { totalGbp } from "@/lib/set-share";

/**
 * Every set we price, most valuable first.
 *
 * THE HUB THAT WASN'T THERE. Set pages have carried the internal linking since
 * they shipped — a card page links up to its set and across to six siblings —
 * but the linking only ever ran one way. Nothing pointed DOWN: no page listed
 * the sets, the home page linked to none of them, and the only routes in were
 * a card page or the sitemap. So a visitor who arrived at the front door could
 * not browse at all; they had to search a card, land on a published one, and
 * click up. 92 sets nobody could reach without knowing a card in them first.
 *
 * It is also the page with the broadest query behind it. "Most valuable
 * Pokémon cards" is a search; "most valuable cards in Prismatic Evolutions" is
 * a search; this page is the one that can answer the first and route to the
 * second, which is exactly the shape Google wants a site to have.
 *
 * ON THE HOUR, not per request — see ./cached-sets. The DATA is what is
 * cached, not the page: rendering 92 rows is nothing, and the read behind them
 * is everything.
 *
 * Rendered on demand rather than prerendered, which is deliberate and was
 * caught by the build. `export const revalidate` on a page with no dynamic
 * segment makes Next generate it AT BUILD TIME, so `npm run build:public`
 * started demanding Supabase credentials — and CLAUDE.md tells anyone working
 * here to run that build before merging. A deploy that needs a live database
 * to compile is a deploy that breaks when the database blinks.
 */
export const dynamic = "force-dynamic";
// Headroom over loadAllSets' own 7s budget: the budget is what keeps a slow
// read from reaching this limit, and this is what keeps the budget from being
// the thing that decides the page.
export const maxDuration = 30;

export async function generateMetadata() {
  return {
    title: "Pokémon set values — every set we price",
    description:
      "The most expensive cards in every Pokémon set, and what they sell for on eBay UK. Real sold listings, with the workings behind every price.",
    alternates: { canonical: "/sets" },
    openGraph: {
      title: "Pokémon set values — every set we price",
      description: "What the chase cards in each Pokémon set are worth, from real eBay UK sold listings.",
      type: "website",
      images: [{ url: "/sets/share.png", width: 1200, height: 630,
                 alt: "The most valuable Pokémon sets, priced from eBay UK sold listings" }]
    },
    twitter: {
      card: "summary_large_image",
      title: "Pokémon set values — every set we price",
      description: "What the chase cards in each Pokémon set are worth, from real eBay UK sold listings.",
      images: ["/sets/share.png"]
    }
  };
}

export default async function SetsPage({ searchParams }) {
  const era = eraByKey(String((await searchParams)?.era || ""));
  // THIS PAGE MUST NOT 500, and it did — twice. It is linked from the front
  // page, so a failure here removes the only route into 92 sets and hands the
  // visitor an error with nowhere to go.
  //
  // So setsView never throws: with no database at all it still lists the sets.
  const view = await setsView(), { complete, ranked } = view;
  // Every address here keeps the one canonical, /sets: an era is a way through it, not another page.
  const mine = (s) => !era || eraOf(s)?.key === era.key, sets = view.sets.filter(mine), rest = view.rest.filter(mine), soon = view.soon.filter(mine);
  const some = new Set([...view.sets, ...view.rest].map((s) => eraOf(s)?.key));

  const priced = sets.filter((s) => s.totalPence != null);

  return (
    <main>
      <PageHead title={era ? `${era.label} sets` : "Pokémon sets"} info={
        <>
          <span>The figure on a set is what its {ranked ? "most expensive cards" : "cards"} come to together, from what each really sold for on eBay UK. It isn&rsquo;t the price of a sealed box.</span>
          <span>Graded, damaged, fake and bundled copies aren&rsquo;t counted.</span>
          {!ranked && priced.length < sets.length && <span>{sets.length - priced.length} {sets.length - priced.length === 1 ? "set is" : "sets are"} waiting on their next refresh{complete ? "" : ", so check back shortly"}.</span>}
        </>}>Tap one to see every card in it.</PageHead>
      <div className="sheet"><div className="screen">
        <nav className="subtabs eras" aria-label="Eras">
          <a href="/sets" aria-current={era ? undefined : "page"}>All eras</a>
          {ERAS.filter((e) => some.has(e.key)).map((e) => <a key={e.key} href={`/sets?era=${e.key}`} aria-current={era?.key === e.key ? "page" : undefined}>{e.label}</a>)}
        </nav>
        {soon.map((s) => (
          <p className="body" key={s.slug} style={{ marginBottom: 24 }}>
            {s.out ? "Just out" : "Coming next"}: <a className="link" href={`/set/${s.slug}`}>{s.name}</a>, {s.out ? `released on ${fullDate(s.released)}. Prices start once enough cards have sold.` : `in UK shops on ${fullDate(s.released)}.`}
          </p>
        ))}

        <div className="gallery">
          {sets.map((s) => (
            <a className="shelf" href={`/set/${s.slug}`} key={s.slug}>
              {/* The set's top card stands for it. Free: the image URL is
                  already in the list. */}
              <span className="stand"><CardArt src={s.top ? s.top.image : null} alt={s.top ? s.top.name : s.name} /></span>
              <b>{s.name}</b>
              {s.totalPence != null && <b className="amount">{totalGbp(s.totalPence)}</b>}
              {/* What the figure IS, on every one. A total with no label is the
                  kind of number people quote back at you as one card's price. */}
              <span>
                {s.totalPence == null ? (ranked ? `${s.cards} ${s.cards === 1 ? "card" : "cards"}, not ranked yet` : "Prices coming") : `for ${ranked ? "its top " : ""}${s.priced} ${s.priced === 1 ? "card" : "cards together"}`}
                {s.priced < s.cards && s.totalPence != null ? ` of ${s.cards}` : ""}
              </span>
              {s.top && <span>Top card: {s.top.name}, {gbp(s.top.pence)}</span>}
            </a>
          ))}
        </div>

        {rest.length > 0 && (
          <section className="setlist">
            <h2>{era ? `Every other ${era.label} set` : "Every other set"}</h2>
            <div className="pills">{rest.map((s) => <a className="pill" key={s.slug} href={`/set/${s.slug}`}><b>{s.name}</b>{s.released && <span>{s.released.slice(0, 4)}</span>}</a>)}</div>
          </section>
        )}
        <p className="body" style={{ marginTop: 26 }}>
          Or browse <a className="link" href="/pokemon">cards by Pokémon</a>, <a className="link" href={era ? `/sealed?era=${era.key}` : "/sealed"}>{era ? `${era.label} sealed boxes` : "sealed boxes"}</a> and <a className="link" href="/japanese">Japanese cards</a>
        </p>
      </div></div>
    </main>
  );
}
