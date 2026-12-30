/**
 * Something to post today. Each idea is a filter plus the words, so choosing
 * one fills the whole post. They turn over daily off the date, and only offer
 * sets and artists the database has enough of.
 */
import { SEALED_TYPES } from "../market/items-shared.js";
import { budgetTitle } from "./post.js";
import { GOOD } from "./worth.js";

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
  const set = (s, label) => s && { key: `set-${s.lang}-${s.slug}`, label: label || s.name, title: s.name, subtitle: `The ${COUNT} most expensive ${s.lang === "ja" ? "Japanese " : ""}cards in the set`, filter: { kind: "card", lang: s.lang, set: s.slug } };
  const mon = (name, lang) => ({ key: `mon-${lang}-${name}`, label: `${lang === "ja" ? "Japanese " : ""}${name}`, title: `${name}${lang === "ja" ? " in Japanese" : ""}`, subtitle: `The ${COUNT} most expensive ${lang === "ja" ? "Japanese" : "English"} ${name} cards`, filter: { kind: "card", lang, name } });
  const sealedKinds = ["elite-trainer-box", "booster-box", "booster-bundle", "tin", "box-set", "booster"];
  const sealed = turn(sealedKinds, day);
  const artist = turn((facets?.artists || []).filter((a) => a.count >= COUNT).slice(0, 60), day);
  const out = [
    set(en[0]), set(en[1]), set(turn(recent, day)), set(turn(older, day)),
    mon(turn(FAVOURITES, day), "en"), mon(turn(FAVOURITES, day, 1), "en"), mon(turn(FAVOURITES, day, 2), "ja"), set(ja[0], ja[0] && `${ja[0].name} (Japanese)`),
    { key: `sealed-${sealed}`, label: SEALED_TYPES[sealed], title: SEALED_TYPES[sealed], subtitle: `The ${COUNT} most expensive, sealed`, filter: { kind: "sealed", lang: "en", sealedType: sealed } },
    { key: "supporters", label: "Supporters", title: "Supporter cards", subtitle: `The ${COUNT} most expensive in English`, filter: { kind: "card", lang: "en", cardType: "supporter" } },
    artist && { key: `artist-${artist.slug}`, label: artist.name, title: artist.name, subtitle: `The ${COUNT} most expensive cards by this artist`, filter: { kind: "card", lang: "en", artist: artist.slug } },
    { key: "risers", label: "Risers", title: "On the way up", subtitle: "The biggest 30-day rises, £20 and over", filter: { kind: "card", lang: "en", sort: "up", min: 20 }, under: "month" },
    { key: "fallers", label: "Fallers", title: "On the way down", subtitle: "The biggest 30-day falls, £20 and over", filter: { kind: "card", lang: "en", sort: "down", min: 20 }, under: "month" }
  ].filter(Boolean);
  return out.filter((x, i) => out.findIndex((y) => y.key === x.key) === i);
}

/** Words for a filter somebody set by hand. */
export function wordsFor(f, facets, n) {
  const set = facets?.sets?.find((s) => s.slug === f.set), artist = facets?.artists?.find((a) => a.slug === f.artist);
  const what = f.kind === "sealed" ? (f.sealedType ? SEALED_TYPES[f.sealedType] : "Sealed products") : f.cardType === "supporter" ? "Supporter cards" : "Cards";
  const title = f.name || set?.name || artist?.name || (f.lane ? { vintage: "Vintage", "mid-era": "Mid-era", modern: "Modern" }[f.lane] + ` ${what.toLowerCase()}` : what);
  const order = { value: "most expensive", cheap: "cheapest", up: "biggest risers", down: "biggest fallers", new: "newest", old: "oldest" }[f.sort] || "most expensive";
  const lang = f.lang === "ja" ? " Japanese" : "";
  const where = f.sort === "ebay" ? " on eBay UK" : "";
  return { title, subtitle: `The ${n} ${/risers|fallers/.test(order) ? `${order} in 30 days` : `${order}${lang} ${f.kind === "sealed" ? "sealed products" : "cards"}${where}`}${f.max ? ` under £${f.max}` : f.min ? `, £${f.min} and over` : ""}` };
}

/** How many an idea puts on each kind of post. */
export const IDEA_COUNTS = { grid: COUNT, spotlight: 1, versus: 2, guess: 6, swing: 6, budget: 6, worth: 6 };

/** The words a kind of post starts with. `words` are the list's own. */
export function wordsForFormat(format, words, { items = [], budget } = {}) {
  // "Cards" is a fair name for a list and says nothing under a title.
  const about = /^(Cards|Sealed products)$/.test(words.title) ? "" : words.title;
  if (format === "worth") return { title: "What\u2019s it worth?", subtitle: GOOD };
  if (format === "spotlight") return { title: items[0]?.name || words.title, subtitle: "" };
  if (format === "versus") return { title: "Which would you rather have?", subtitle: "" };
  if (format === "guess") return { title: "Guess the price", subtitle: about };
  if (format === "swing") return { title: about || "Then and now", subtitle: "Highest price in 120 days against today" };
  if (format === "budget") return { title: budget ? budgetTitle(budget) : "", subtitle: about };
  return { title: words.title, subtitle: words.subtitle };
}

/** Dearest first gives a guess away. The same list always mixes the same way. */
export function mixed(items) {
  const at = (x) => (Math.imul(x.id, 2654435761) >>> 0) / 4294967296;
  const out = [...items].sort((a, b) => at(a) - at(b));
  return out.length > 1 && out.every((x, i) => x === items[i]) ? [...out.slice(1), out[0]] : out;
}

/**
 * Up to `n` things that come to no more than `budget`: one good one, then
 * smaller, each the dearest its share allows and the last whatever is left.
 * `ask` is the Studio's own list search. Null when that fails.
 */
export async function fillBudget(ask, filter, budget, n) {
  const got = [], same = (x) => `${x.kind}|${x.lang}|${x.set}|${x.number || x.name}`;
  let left = budget;
  for (let k = n; k > 0 && left > 0; k--) {
    const most = Math.min(Math.floor((left * 2) / (k + 1)), filter.max ? Math.round(filter.max * 100) : Infinity);
    if (most < 1) break;
    const r = await ask({ ...filter, sort: "value", max: (most / 100).toFixed(2), size: 24 });
    if (!r) return null;
    const x = r.rows.find((y) => y.pence <= most && !got.some((g) => same(g) === same(y)));
    if (!x) continue;
    got.push(x);
    left -= x.pence;
  }
  return got.sort((a, b) => b.pence - a.pence);
}
export default { ideasFor, wordsFor, wordsForFormat, mixed, fillBudget };
