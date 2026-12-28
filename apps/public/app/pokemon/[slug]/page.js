import { cache } from "react";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ItemShelf } from "../../ItemPages";
import { Note, PageHead } from "../../Brand";
import { CardArt, Crumb } from "../../ui";
import { PokemonShelf } from "../parts";
import { pokemonCards, pokemonList } from "../cached";
import { longDate, money } from "@/lib/market/format";
import { itemPath } from "@/lib/market/items";
import { neighbours, pokemonDirectives, pokemonPath, speciesBySlug } from "@/lib/market/pokemon";
import { slugify } from "@/lib/slug";

/**
 * "How much are Gengar cards worth": every one we have a price for, dearest
 * first, English and Japanese kept apart. The prices are Cardmarket's European
 * averages. An English card's own page has the UK sales, and nothing here can
 * spend a search on finding one.
 */
export const dynamic = "force-dynamic";

const FIRST = 30, SIZE = 60;
const LANGUAGES = { en: "English", ja: "Japanese" };
const many = (n, word) => `${n.toLocaleString("en-GB")} ${word}${n === 1 ? "" : "s"}`;
const label = (c) => [c.name, c.number].filter(Boolean).join(" ");

/** The Pokémon and its cards. A name we don't know, or one with nothing priced, is a 404. */
const find = cache(async (raw) => {
  let slug = raw;
  try { slug = decodeURIComponent(raw); } catch { /* not a name, so not found below */ }
  const species = speciesBySlug(slugify(slug));
  if (!species) return {};
  if (species.slug !== slug) return { moved: species.slug };
  return { species, cards: await pokemonCards(slug) };
});

const viewOf = async (searchParams) => {
  const p = (await searchParams) || {};
  const lang = Object.hasOwn(LANGUAGES, String(p.lang)) ? String(p.lang) : null;
  return { lang, page: lang ? Math.min(1000, Math.max(1, parseInt(p.page, 10) || 1)) : 1 };
};

export async function generateMetadata({ params, searchParams }) {
  const { species, cards } = await find((await params).slug);
  const { lang } = await viewOf(searchParams);
  if (!species || !cards?.length) return { title: "Pokémon card prices", robots: { index: false, follow: true } };
  const title = `How much are ${species.name} cards worth?`;
  const description = `${many(cards.length, `${species.name} card`)} with pictures and prices, most expensive first. ${label(cards[0])}${cards[0].set ? ` from ${cards[0].set}` : ""} leads at about ${money(cards[0].pence)}. European averages from Cardmarket, in pounds.`;
  return {
    title, description, ...pokemonDirectives(pokemonPath(species.slug), { count: cards.length, plain: !lang }),
    openGraph: { title, description, type: "website" }, twitter: { card: "summary", title, description }
  };
}

function Language({ species, lang, cards, page }) {
  if (!cards.length) return null;
  const path = pokemonPath(species.slug), href = (n) => `${path}?lang=${lang}${n > 1 ? `&page=${n}` : ""}`;
  const pages = Math.ceil(cards.length / SIZE), at = Math.min(page || 1, pages);
  const shown = page ? cards.slice((at - 1) * SIZE, at * SIZE) : cards.slice(0, FIRST);
  return (
    <section className="pk-lang" id={lang}>
      <h2>{LANGUAGES[lang]} {species.name} cards</h2>
      <p className="micro listcount">
        {many(cards.length, "card")}, Cardmarket averages. {lang === "en" ? "Tap one for what it sells for on eBay UK." : "We don’t have UK sold prices for Japanese cards yet."}
      </p>
      <ItemShelf items={shown} />
      {!page && cards.length > FIRST && <p className="pk-more"><Link className="btn ghost" href={href(1)} prefetch={false}>See all {cards.length} {LANGUAGES[lang]} cards</Link></p>}
      {page && pages > 1 && (
        <div className="pager">
          {at > 1 ? <Link className="btn ghost" href={href(at - 1)} prefetch={false}>Back</Link> : <span />}
          <span className="micro">Page {at} of {pages}</span>
          {at < pages ? <Link className="btn ghost" href={href(at + 1)} prefetch={false}>Next</Link> : <span />}
        </div>
      )}
    </section>
  );
}

export default async function PokemonPage({ params, searchParams }) {
  const { species, cards, moved } = await find((await params).slug);
  if (moved) permanentRedirect(pokemonPath(moved));
  if (!species || cards?.length === 0) notFound();
  if (!cards) {
    return (
      <main>
        <Crumb back="/pokemon" label="All Pokémon" />
        <PageHead title={`${species.name} card prices`} />
        <div className="sheet"><div className="screen"><Note>These prices aren&rsquo;t ready yet. They are rebuilt every morning. In the meantime you can <Link className="link" href="/">price any English card</Link>.</Note></div></div>
      </main>
    );
  }

  const { lang, page } = await viewOf(searchParams);
  const index = await pokemonList();
  const by = { en: cards.filter((c) => c.lang === "en"), ja: cards.filter((c) => c.lang === "ja") };
  const top = cards[0], cheapest = cards.at(-1);
  const near = index ? neighbours(index.list, species.slug) : [];
  const where = (c) => [c.set, c.lang === "ja" && "Japanese"].filter(Boolean).join(", ");

  return (
    <main>
      <Crumb back="/pokemon" label="All Pokémon" />
      <PageHead title={`${species.name} card prices`}>
        What {species.name} cards go for, most expensive first. Prices are Cardmarket&rsquo;s European averages in pounds, all conditions together, not UK sold prices.
      </PageHead>
      <div className="sheet"><div className="screen">
        {lang ? (
          <>
            <p className="body listcount"><Link className="link" href={pokemonPath(species.slug)}>Back to every {species.name} card</Link></p>
            {by[lang].length ? <Language species={species} lang={lang} cards={by[lang]} page={page} /> : <Note>We don&rsquo;t have a price for any {LANGUAGES[lang]} {species.name} cards.</Note>}
          </>
        ) : (
          <>
            <section className="pk-top">
              <Link className="pk-pic" href={itemPath(top)} prefetch={false} aria-label={label(top)}><CardArt src={top.image} alt={top.name} /></Link>
              <div className="pk-price">
                <p className="price-l">{cards.length === 1 ? "The one we price, on average" : "The most expensive, on average"}</p>
                <b className="block">{money(top.pence)}</b>
              </div>
              <div className="pk-facts">
                <p><Link className="link" href={itemPath(top)} prefetch={false}>{label(top)}</Link>{where(top) && <>, {where(top)}</>}</p>
                {cards.length > 1 && <p>Cheapest here: <b>{money(cheapest.pence)}</b> for <Link className="link" href={itemPath(cheapest)} prefetch={false}>{label(cheapest)}</Link>{where(cheapest) && <>, {where(cheapest)}</>}</p>}
                <p>We price <b>{many(cards.length, "card")}</b>{by.en.length > 0 && by.ja.length > 0 ? `: ${by.en.length} English and ${by.ja.length} Japanese` : `, ${cards.length === 1 ? "" : "all "}${by.ja.length ? "Japanese" : "English"}`}</p>
              </div>
            </section>
            <Language species={species} lang="en" cards={by.en} />
            <Language species={species} lang="ja" cards={by.ja} />
          </>
        )}

        {near.length > 0 && (
          <section className="pk-lang">
            <div className="boardhead"><h2>Near {species.name} in the Pokédex</h2><Link className="link" href="/pokemon">All Pokémon</Link></div>
            <PokemonShelf list={near} six />
          </section>
        )}
        <p className="micro basis">
          Prices are Cardmarket&rsquo;s European averages, all conditions together, turned into pounds. Data to {longDate(top.asOf)}. They
          aren&rsquo;t UK sold prices, and they aren&rsquo;t advice. Cards averaging under about £1 aren&rsquo;t listed, so a common one can cost less.
          A card with two Pokémon on it is on both their pages. Pictures come from TCGplayer and TCGdex.
        </p>
      </div></div>
    </main>
  );
}
