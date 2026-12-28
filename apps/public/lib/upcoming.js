/**
 * Sets that are announced but not out. One entry gives a set its page, at the
 * address it keeps: /set/<name>. On the day it comes out the page says so, and
 * once the set has a ranking (lib/set-board.js) the ordinary set page takes
 * over. Nothing here has to be removed for that.
 *
 * To add one: `name` as Cardmarket will have it, which is the set's own name
 * without the series, and only facts read on the pages in `sources`. A fact we
 * aren't sure of is left out. No asking prices, no guesses at what a card will
 * fetch.
 */
import { slugify } from "./slug.js";

export const UPCOMING = [
  {
    name: "Flowing Fists", series: "Mega Evolution",
    released: "2027-02-06", prerelease: "2027-01-23", online: "2027-02-04",
    size: "Over 110",
    features: ["Mega Lucario Z ex", "Mega Garchomp Z ex", "Mega Absol Z ex", "Mega Glimmora ex"],
    news: "The first set with Z Mega Evolution Pokémon, which come from the Mega Dimension add-on for the game Pokémon Legends: Z-A.",
    counts: [["Mega Evolution Pokémon ex", 5], ["Other Pokémon ex", 4], ["Illustration rares", 11], ["Ultra rares", 17], ["Special illustration rares", 6]],
    // What the UK distributor recommends shops charge for one, never what a shop is asking.
    rrp: [["Booster pack", 429], ["3-pack blister", 1399], ["Booster Bundle, 6 packs", 2499], ["Elite Trainer Box", 4999]],
    japan: { shared: "Mega Lucario Z ex, Mega Garchomp Z ex and Mega Absol Z ex", name: "Hadou Seeker", also: "Aura Seeker", released: "2026-11-27" },
    read: "2026-12-28",
    sources: [
      ["The Pokémon Company’s announcement", "https://press.pokemon.com/en/releases/MEDIA-ALERT-Z-Mega-Evolution-Pokemon-to-Debut-in-New-Pokemon-Trading-C"],
      ["Pokémon UK on the prerelease", "https://www.pokemon.com/uk/news/play-at-a-pokemon-tcg-mega-evolution-flowing-fists-prerelease-event"],
      ["ICv2 on the number of cards", "https://icv2.com/articles/news/view/63927/the-pokemon-company-announced-mega-evolution-flowing-fists"],
      ["Asmodee UK’s recommended prices", "https://www.asmodee.co.uk/products/pok1010739101-pokemon-tcg-mega-evolution-flowing-fists-elite-trainer-box-1"],
      ["The Japanese set’s own page", "https://www.pokemon-card.com/ex/m7/"]
    ]
  }
];

const UK = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
/** Today in the UK, as 2027-02-06, which is how the dates above compare. */
export const ukDay = (now = Date.now()) => UK.format(new Date(now));

const seen = (s, today) => ({ ...s, slug: slugify(s.name), out: today >= s.released, played: today >= s.prerelease });
export function upcomingSets(now) { const today = ukDay(now); return UPCOMING.map((s) => seen(s, today)); }
export const findUpcoming = (slug, now) => upcomingSets(now).find((s) => s.slug === slug) || null;

/**
 * The /sets list with an unreleased set taken out, and the sets it should
 * point to instead. People sell cards before a set is out, so a ranking can
 * exist early, and those aren't prices we show.
 */
export function withUpcoming(sets, now) {
  const all = upcomingSets(now), early = new Set(all.filter((s) => !s.out).map((s) => s.slug));
  const listed = sets.filter((s) => !early.has(s.slug)), has = new Set(listed.map((s) => s.slug));
  return { sets: listed, soon: all.filter((s) => !has.has(s.slug)) };
}

/**
 * Sales made before anybody could have had the card in hand. A pre-order is a
 * bet on a card, not a price for one, and ninety days of sales would still be
 * carrying them in May. A sale with no date stays.
 */
export function preorders(comps, setName) {
  const slug = slugify(setName || ""), set = slug && UPCOMING.find((s) => slugify(s.name) === slug);
  return set ? comps.filter((c) => { const at = Date.parse(c.endedAt || ""); return Number.isFinite(at) && ukDay(at) < set.prerelease; }) : [];
}

/** 6 February 2027 */
export const fullDate = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** Saturday 6 February. The heading above it has the year. */
export const rowDate = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).replace(",", "");

/** What its link unfurls as. No price on it, and the date is its own. */
export const upcomingPicture = (s) => ({ title: s.name, line: s.out ? `Out since ${fullDate(s.released)}` : `Out in the UK on ${fullDate(s.released)}`, features: s.features.slice(0, 4), foot: s.out ? "Card prices as soon as enough have sold" : "Card prices start once they really sell" });

export function upcomingMeta(s) {
  const lead = s.features.slice(0, 2).join(" and ");
  return s.out
    ? { title: `${s.name} card prices and set details`, description: `${s.name} came out on ${fullDate(s.released)}. What each card sells for on eBay UK goes here once enough have sold, along with what’s in the set.` }
    : { title: `${s.name} UK release date, cards and prices`, description: `${s.name} is out in the UK on ${fullDate(s.released)}, with ${lead}. The dates, what’s in it and what packs should cost. Card prices start once they really sell.` };
}
