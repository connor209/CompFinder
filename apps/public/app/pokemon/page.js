import Link from "next/link";
import { MarketTabs } from "../market/parts";
import { Note, PageHead } from "../Brand";
import { PokemonShelf } from "./parts";
import { pokemonList } from "./cached";
import { longDate } from "@/lib/market/format";
import { searchPokemon } from "@/lib/market/pokemon";

/** Every Pokémon with a priced card, a page at a time. */
export const dynamic = "force-dynamic";

const SIZE = 60;
const GENERATIONS = ["Red and Blue", "Gold and Silver", "Ruby and Sapphire", "Diamond and Pearl", "Black and White", "X and Y", "Sun and Moon", "Sword and Shield", "Scarlet and Violet"];
const ORDERS = {
  value: ["Most expensive card", (a, b) => b.pence - a.pence || a.no - b.no],
  cards: ["Most cards", (a, b) => b.en + b.ja - a.en - a.ja || a.no - b.no],
  number: ["Pokédex number", (a, b) => a.no - b.no],
  name: ["A to Z", (a, b) => a.name.localeCompare(b.name, "en")]
};
const one = (p, k) => String((Array.isArray(p[k]) ? p[k][0] : p[k]) || "").trim();

export async function generateMetadata({ searchParams }) {
  const p = (await searchParams) || {};
  const title = "Pokémon card prices by Pokémon";
  const description = "Pick a Pokémon and see what its cards are worth, English and Japanese, most expensive first. European averages from Cardmarket in pounds, updated every morning.";
  // The plain page is for search engines, once there is something on it.
  const plain = !["q", "gen", "sort", "page"].some((k) => one(p, k)) && !!(await pokemonList());
  return {
    title, description, openGraph: { title, description, type: "website" }, twitter: { card: "summary", title, description },
    ...(plain ? { alternates: { canonical: "/pokemon" } } : { robots: { index: false, follow: true } })
  };
}

export default async function PokemonIndexPage({ searchParams }) {
  const p = (await searchParams) || {};
  const q = one(p, "q").slice(0, 60);
  const gen = Number(one(p, "gen")) >= 1 && Number(one(p, "gen")) <= GENERATIONS.length ? String(Math.trunc(Number(one(p, "gen")))) : "";
  const sort = Object.hasOwn(ORDERS, one(p, "sort")) ? one(p, "sort") : "value";
  const index = await pokemonList();
  // Sorted first, so a search keeps the order but puts the exact name on top.
  const list = index ? searchPokemon(index.list.filter((s) => !gen || s.gen === Number(gen)).sort(ORDERS[sort][1]), q) : [];
  const pages = Math.max(1, Math.ceil(list.length / SIZE));
  const page = Math.min(pages, Math.max(1, parseInt(one(p, "page"), 10) || 1));
  const href = (n) => {
    const s = new URLSearchParams(Object.entries({ q, gen, sort: sort === "value" ? "" : sort, page: n > 1 ? n : "" }).filter(([, v]) => v !== ""));
    return s.size ? `/pokemon?${s}` : "/pokemon";
  };
  return (
    <main>
      <PageHead title="Card prices by Pokémon">Pick one to see what its cards go for. Prices are Cardmarket&rsquo;s European averages in pounds, not UK sold prices.</PageHead>
      <div className="sheet"><div className="screen">
        <MarketTabs on="/pokemon" />
        <form className="panel filters four" action="/pokemon">
          <label>Name<input name="q" defaultValue={q} placeholder="Such as Gengar" /></label>
          <label>First seen in<select name="gen" defaultValue={gen}><option value="">Any game</option>{GENERATIONS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}</select></label>
          <label>Order<select name="sort" defaultValue={sort}>{Object.entries(ORDERS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <button className="btn">Show</button>
        </form>
        {!index ? <Note>These prices aren&rsquo;t ready yet. They are rebuilt every morning. In the meantime you can <Link className="link" href="/">price any English card</Link>.</Note>
          : !list.length ? <Note>No Pokémon with a priced card matches that. <Link className="link" href="/pokemon">Show them all</Link></Note> : (
            <>
              <p className="micro listcount">{list.length === 1 ? "1 Pokémon" : `${list.length.toLocaleString("en-GB")} Pokémon`}, each shown on its most expensive card</p>
              <PokemonShelf list={list.slice((page - 1) * SIZE, page * SIZE)} />
              {pages > 1 && (
                <div className="pager">
                  {page > 1 ? <Link className="btn ghost" href={href(page - 1)} prefetch={false}>Back</Link> : <span />}
                  <span className="micro">Page {page} of {pages}</span>
                  {page < pages ? <Link className="btn ghost" href={href(page + 1)} prefetch={false}>Next</Link> : <span />}
                </div>
              )}
              <p className="micro basis">
                Prices are Cardmarket&rsquo;s European averages, all conditions together, turned into pounds. Data to {longDate(index.asOf)}. They aren&rsquo;t UK sold prices,
                and they aren&rsquo;t advice. Cards averaging under about £1 aren&rsquo;t counted. Pictures come from TCGplayer and TCGdex.
              </p>
            </>
          )}
      </div></div>
    </main>
  );
}
