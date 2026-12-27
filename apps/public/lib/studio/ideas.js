/**
 * Something to post today. Each idea is a filter plus the words, so choosing
 * one fills the whole post. They turn over daily off the date, and only offer
 * sets and artists the database has enough of.
 */
import { SEALED_TYPES } from "../market/items-shared.js";

const FAVOURITES = ["Charizard", "Pikachu", "Umbreon", "Gengar", "Rayquaza", "Mewtwo", "Eevee", "Lugia", "Sylveon", "Blastoise", "Mew", "Espeon", "Greninja", "Snorlax", "Dragonite",
  "Gardevoir", "Vaporeon", "Giratina", "Lucario", "Leafeon", "Venusaur", "Arceus", "Jolteon", "Tyranitar", "Magikarp", "Glaceon", "Suicune", "Bulbasaur", "Flareon", "Gyarados", "Celebi", "Squirtle",
  "Garchomp", "Ninetales", "Alakazam", "Jirachi", "Psyduck", "Darkrai", "Lapras", "Cubone", "Mimikyu", "Zapdos"];
export const COUNT = 15;

const turn = (list, day, step = 0) => (list.length ? list[(((day * 1 + step) % list.length) + list.length) % list.length] : null);
const newest = (a, b) => String(b.released || "").localeCompare(String(a.released || ""));

/** [{ key, label, title, subtitle, filter }] for a date like 2026-12-27. */
export function ideasFor(date, facets) {
  const day = Math.floor(Date.parse(`${date}T12:00:00Z`) / 86400000);
  const sets = (facets?.sets || []).filter((s) => s.kind === "card" && s.count >= COUNT);
  const en = sets.filter((s) => s.lang === "en").sort(newest), ja = sets.filter((s) => s.lang === "ja").sort(newest);
  const older = en.slice(3).filter((s) => s.lane !== "modern"), recent = en.slice(3).filter((s) => s.lane === "modern");
  const set = (s, label) => s && { key: `set-${s.lang}-${s.slug}`, label: label || s.name, title: s.name, subtitle: `The ${COUNT} dearest ${s.lang === "ja" ? "Japanese " : ""}cards in the set`, filter: { kind: "card", lang: s.lang, set: s.slug } };
  const mon = (name, lang) => ({ key: `mon-${lang}-${name}`, label: `${lang === "ja" ? "Japanese " : ""}${name}`, title: `${name}${lang === "ja" ? " in Japanese" : ""}`, subtitle: `The ${COUNT} dearest ${lang === "ja" ? "Japanese" : "English"} ${name} cards`, filter: { kind: "card", lang, name } });
  const sealedKinds = ["elite-trainer-box", "booster-box", "booster-bundle", "tin", "box-set", "booster"];
  const sealed = turn(sealedKinds, day);
  const artist = turn((facets?.artists || []).filter((a) => a.count >= COUNT).slice(0, 60), day);
  const out = [
    set(en[0]), set(en[1]), set(turn(recent, day)), set(turn(older, day)),
    mon(turn(FAVOURITES, day), "en"), mon(turn(FAVOURITES, day, 1), "en"), mon(turn(FAVOURITES, day, 2), "ja"), set(ja[0], ja[0] && `${ja[0].name} (Japanese)`),
    { key: `sealed-${sealed}`, label: SEALED_TYPES[sealed], title: SEALED_TYPES[sealed], subtitle: `The ${COUNT} dearest, sealed`, filter: { kind: "sealed", lang: "en", sealedType: sealed } },
    { key: "supporters", label: "Supporters", title: "Supporter cards", subtitle: `The ${COUNT} dearest in English`, filter: { kind: "card", lang: "en", cardType: "supporter" } },
    artist && { key: `artist-${artist.slug}`, label: artist.name, title: artist.name, subtitle: `The ${COUNT} dearest cards by this artist`, filter: { kind: "card", lang: "en", artist: artist.slug } },
    { key: "risers", label: "Risers", title: "On the way up", subtitle: "The biggest 30-day rises, £20 and over", filter: { kind: "card", lang: "en", sort: "up", min: 20 }, under: "month" }
  ].filter(Boolean);
  return out.filter((x, i) => out.findIndex((y) => y.key === x.key) === i);
}

/** Words for a filter somebody set by hand. */
export function wordsFor(f, facets, n) {
  const set = facets?.sets?.find((s) => s.slug === f.set), artist = facets?.artists?.find((a) => a.slug === f.artist);
  const what = f.kind === "sealed" ? (f.sealedType ? SEALED_TYPES[f.sealedType] : "Sealed products") : f.cardType === "supporter" ? "Supporter cards" : "Cards";
  const title = f.name || set?.name || artist?.name || (f.lane ? { vintage: "Vintage", "mid-era": "Mid-era", modern: "Modern" }[f.lane] + ` ${what.toLowerCase()}` : what);
  const order = { value: "dearest", cheap: "cheapest", up: "biggest risers", down: "biggest fallers", new: "newest", old: "oldest" }[f.sort] || "dearest";
  const lang = f.lang === "ja" ? " Japanese" : "";
  return { title, subtitle: `The ${n} ${/risers|fallers/.test(order) ? `${order} in 30 days` : `${order}${lang} ${f.kind === "sealed" ? "sealed products" : "cards"}`}${f.max ? ` under £${f.max}` : f.min ? `, £${f.min} and over` : ""}` };
}
export default { ideasFor, wordsFor };
