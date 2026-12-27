import Link from "next/link";
import { CardArt } from "../ui";
import { money } from "@/lib/market/format";
import { pokemonPath } from "@/lib/market/pokemon";

/** Pokémon as a shelf, each standing behind its dearest card. */
export function PokemonShelf({ list, six }) {
  return (
    <div className={six ? "gallery six" : "gallery"}>
      {list.map((p) => {
        const n = p.en + p.ja;
        return (
          <Link className="shelf" href={pokemonPath(p.slug)} key={p.slug} prefetch={false}>
            <span className="stand"><CardArt src={p.image} alt={p.name} /></span>
            <b>{p.name}</b>
            <span>{n} {n === 1 ? "card" : "cards"}, {n === 1 ? "" : "up to "}{money(p.pence)}</span>
          </Link>
        );
      })}
    </div>
  );
}
