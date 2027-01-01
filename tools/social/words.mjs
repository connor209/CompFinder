/**
 * What the daily posts say: captions, hashtags, and what each feed picture
 * shows, for people who can't see it. No network and no clock.
 *
 * The first line is what search reads and what YouTube uses as the title, so
 * it says it's Pokémon cards and that it's the UK. Quiz and answer go out as
 * Stories, which carry no words, so theirs are only ever seen in Telegram.
 */
import { pokemonOn } from "../../apps/public/lib/market/pokemon-name.js";

export const SITE = "lastcomp.co.uk";
const gbp = (p) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** "up 22%", rounded the way the picture rounds it. */
const moved = (c) => `${c.pct > 0 ? "up" : "down"} ${Math.abs(Math.round(c.pct * 100))}%`;
const card = (c) => `${c.name} (${c.set} ${c.number})`;

/* -- hashtags ------------------------------------------------------------------ */
export const STEADY = ["PokemonTCG", "PokemonCards", "PokemonCardsUK"];
/** Instagram takes five on a post, and TikTok is reported to as well. */
export const MAX_TAGS = 5;
const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’‘♀♂]/g, "").match(/[A-Za-z0-9]+/g) || [];
const asTag = (s) => plain(s).map((w) => w[0].toUpperCase() + w.slice(1)).join("");
/** One word on its own means something else ("Jungle"), and a number isn't a hashtag at all ("151"). */
export const setTag = (set) => (!plain(set).length ? null : plain(set).length === 1 && !/^pok[eé]mon/i.test(set) ? `Pokemon${asTag(set)}` : asTag(set));
/** The Pokémon on a card. A trainer has none. */
export const pokemonTags = (c) => pokemonOn(c.name).map((s) => asTag(s.name));
/** The line of hashtags: the steady ones, then what is on this post, most telling first. */
export function tagLine(...own) {
  const seen = new Set(), tags = [...STEADY, ...own].filter((t) => t && t.length <= 30 && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
  return tags.slice(0, MAX_TAGS).map((t) => `#${t}`).join(" ");
}
/** On a line of their own, so whatever takes a sentence out of the words leaves them alone. */
const withTags = (text, ...own) => `${text}\n\n${tagLine(...own)}`;

/* -- captions ------------------------------------------------------------------- */
export const CAPTIONS = {
  comp: (c) => withTags(`Comp of the Day for Pokémon cards in the UK: ${card(c)}. Last comp ${gbp(c.lastPence)}. ${c.sales} eBay UK sales in 30 days, junk left out. Full comps at ${SITE}`, ...pokemonTags(c), setTag(c.set)),
  // Number 1 is kept back until the last picture, so no tag names it either. A general one fills the space.
  top: (t) => withTags(`Top 5 most expensive Pokémon cards in ${t.set} (UK prices). By eBay UK sold median, last 30 days. Which one surprises you? Every sale behind them: ${SITE}/links`, setTag(t.set), "PokemonCollector"),
  movers: ({ up: [u], down: [d] }) => withTags(`Last week's biggest Pokémon card movers in the UK: ${card(u)} is ${moved(u)} and ${card(d)} is ${moved(d)}. By eBay UK sold median, last week against the week before. Every sale behind them: ${SITE}/links`,
    ...(pokemonTags(u).length ? pokemonTags(u).slice(0, 1) : [setTag(u.set)]), ...(pokemonTags(d).length ? pokemonTags(d).slice(0, 1) : [setTag(d.set)])),
  grades: (c) => withTags(`What a Pokémon card sells for in the UK raw, in a PSA 9 and in a PSA 10: ${card(c)}. Raw ${gbp(c.medianPence)}, PSA 9 ${gbp(c.nine.pence)}, PSA 10 ${gbp(c.ten.pence)}. eBay UK sold median, before grading costs and fees. Raw, 9 or 10: which would you buy? More cards at ${SITE}/grading`, ...pokemonTags(c), setTag(c.set)),
  budget: (b) => withTags(`What £${b.budgetPence / 100} buys in Pokémon cards in the UK: ${b.cards.map((c) => `${card(c)} ${gbp(c.medianPence)}`).join(", ")}. That's ${gbp(b.totalPence)} with postage, by eBay UK sold median. What would you have bought instead? Every sale behind them: ${SITE}/links`, "PokemonCollector", ...pokemonTags(b.cards[0]).slice(0, 1)),
  pair: ({ cards: [a, b] }) => withTags(`Two Pokémon cards that sell for the same money in the UK: ${card(a)} at ${gbp(a.medianPence)} or ${card(b)} at ${gbp(b.medianPence)}. You can only have one. A or B? Every sale behind them: ${SITE}/links`,
    ...(pokemonTags(a).length ? pokemonTags(a).slice(0, 1) : [setTag(a.set)]), ...(pokemonTags(b).length ? pokemonTags(b).slice(0, 1) : [setTag(b.set)])),
  quiz: (c) => `Higher or lower? ${c.name} last sold for above or below ${gbp(c.linePence)}? Answer tomorrow.`,
  guess: (c) => withTags(`Guess the UK price of this Pokémon card. ${card(c)}: ${gbp(c.options[0])}, ${gbp(c.options[1])} or ${gbp(c.options[2])}? Comment A, B or C before the answer. Every sale behind it: ${SITE}/links`, ...pokemonTags(c), setTag(c.set)),
  answer: (c) => `Yesterday's answer: ${c.lastPence > c.linePence ? "higher" : "lower"}. ${c.name} last sold for ${gbp(c.lastPence)}, against ${gbp(c.linePence)}. eBay UK sold.`
};

/* -- what each picture shows ------------------------------------------------------ */
const say = (s) => s.slice(0, 1000); // Instagram's limit
/** One line a picture, in the order daySet() draws them. Feed pictures only: Instagram takes none on a Reel or a Story. */
export const ALTS = {
  comp: (c) => [say(`Pokémon card ${card(c)}, with its raw eBay UK sales over 30 days as a bar chart. Last comp ${gbp(c.lastPence)}, 30-day median ${gbp(c.medianPence)}, ${c.sales} sales counted.`)],
  top: (t) => [say(`Cover: the top 5 most expensive Pokémon cards in ${t.set}, by what they really sell for on eBay UK. Four cards show and number 1 is hidden.`),
    ...t.cards.map((c, i) => say(`Number ${i + 1}: ${card(c)}. 30-day eBay UK sold median ${gbp(c.medianPence)}, from ${c.sales} sales.`)).reverse()],
  movers: (m) => [say(`Last week's Pokémon card movers on eBay UK. Up most: ${m.up.map((c) => `${c.name} ${moved(c)} to ${gbp(c.nowPence)}`).join(", ")}. Down most: ${m.down.map((c) => `${c.name} ${moved(c)} to ${gbp(c.nowPence)}`).join(", ")}.`)],
  grades: (c) => [say(`Pokémon card ${card(c)} and what it sells for on eBay UK. Raw ${gbp(c.medianPence)} from ${c.sales} sales, PSA 9 ${gbp(c.nine.pence)} from ${c.nine.sales}, PSA 10 ${gbp(c.ten.pence)} from ${c.ten.sales}.`)],
  budget: (b) => [say(`What £${b.budgetPence / 100} buys in Pokémon cards on eBay UK: ${b.cards.map((c) => `${card(c)} ${gbp(c.medianPence)}`).join(", ")}. Together ${gbp(b.totalPence)}.`)],
  pair: ({ cards: [a, b] }) => [say(`Two Pokémon cards side by side. A is ${card(a)}, ${gbp(a.medianPence)}. B is ${card(b)}, ${gbp(b.medianPence)}. Both eBay UK sold medians.`)],
  explainer: (e) => [say(`${e.title.replace(/[[\]]/g, "").replace(/\w$/, "$&.")} ${e.lines.map(([a, b]) => `${a}${/[.?!]$/.test(a) ? "" : ":"} ${b}`).join(" ")} ${e.end}`)]
};
