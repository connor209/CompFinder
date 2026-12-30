/**
 * "What's it worth?": somebody's pile of cards, priced for them. Pure, so the
 * picture, the page behind it and the reply can't disagree.
 *
 * Every price is eBay UK sold, or one we typed and mark with a star. A card can
 * show one price or a range, and the total adds up whichever each one shows.
 */
import { money } from "../market/format.js";
import { LANGS } from "../market/items-shared.js";
import { versionLabel } from "./versions.js";

const pence = (v) => (Number.isInteger(v) && v > 0 && v < 1e9 ? v : null);
const count = (v, most) => (Number.isInteger(v) && v > 0 ? Math.min(v, most) : null);

/** The part of a card that is only ever said here, off the wire. */
export const cleanWorth = (x) => ({
  show: x.show === "one" ? "one" : "range", qty: count(x.qty, 999) || 1, sold: pence(x.sold), saleLow: pence(x.saleLow), saleHigh: pence(x.saleHigh),
  mine: pence(x.mine), myLow: pence(x.myLow), myHigh: pence(x.myHigh)
});
export const cleanLot = (r) => ({ rest: count(r.rest, 99999), restPence: count(r.rest, 99999) ? pence(r.restPence) : null, buying: r.buying !== false });

/**
 * { pence, low, high, own, crossed } for one card. A range needs both ends; one
 * without them (too few sales) shows its single price instead.
 */
export function worthOf(x) {
  if (x.show !== "one") {
    const low = x.myLow || x.saleLow, high = x.myHigh || x.saleHigh, own = !!(x.myLow || x.myHigh);
    if (low && high && low > high) return { pence: null, low: null, high: null, own, crossed: true };
    if (low && high && low < high) return { pence: own ? Math.round((low + high) / 2) : x.sold || Math.round((low + high) / 2), low, high, own, crossed: false };
  }
  return { pence: x.mine || x.sold || null, low: null, high: null, own: !!x.mine, crossed: false };
}

/** Whole pounds once it reaches £10, both ends alike, because a range to the penny is pretending. */
function span(low, high, join) {
  const whole = high >= 1000 && low >= 100, say = (p) => (whole ? `£${Math.round(p / 100).toLocaleString("en-GB")}` : `£${(p / 100).toFixed(2)}`);
  return say(low) === say(high) ? say(low) : `${say(low)}${join}${say(high)}`;
}

/** One card's price as it is shown: "£18.20", "£14-£27", a star if it is ours. */
export const worthText = (x) => (x.low ? span(x.low, x.high, "-") : money(x.pence)) + (x.own ? "*" : "");

/** Most valuable first, by what one copy is worth. */
export const byWorth = (items) => [...items].sort((a, b) => (b.pence || 0) - (a.pence || 0));

/** The whole pile: what it comes to, and how many cards that is. */
export function lotOf(post) {
  const sum = (end) => post.items.reduce((n, x) => n + (x[end] || x.pence || 0) * (x.qty || 1), 0) + (post.restPence || 0);
  return { low: sum("low"), high: sum("high"), cards: post.items.reduce((n, x) => n + (x.qty || 1), 0) };
}
export const lotText = (post, join = " to ") => { const { low, high } = lotOf(post); return span(low, high, join); };

/** What the total takes in beyond the cards drawn, and what it doesn't: up to two short lines. `drawn` is how many cards are on the picture. */
export function lotParts(post, drawn = post.items.length) {
  const more = byWorth(post.items).slice(drawn).reduce((n, x) => n + x.qty, 0), rest = post.rest ? `about ${post.rest.toLocaleString("en-GB")} other card${post.rest === 1 ? "" : "s"}` : "";
  return [more && `With ${more} more on the full list`, rest && `${post.restPence ? (more ? "and" : "With") : more ? "not counting" : "Not counting"} ${rest}`].filter(Boolean);
}
export const lotNote = (post, drawn) => lotParts(post, drawn).join(post.restPence ? " " : ", ");

export const nameOf = (x) => `${x.qty > 1 ? `${x.qty} x ` : ""}${x.name}`;

/** Said wherever prices are: whose they are, and that a photo can't show condition. */
export const GOOD = "If they’re in good condition";
export const WE_BUY = "We buy cards too, so check the prices yourself before you sell to us or anyone else.";

/** The comment to leave under somebody's post. `link` is null for a group that takes links down. */
export function comment(post, link) {
  const top = byWorth(post.items).slice(0, 5), one = post.items.length === 1, own = post.items.some((x) => x.own), note = lotNote(post);
  const line = (x) => `- ${nameOf(x)}${x.number && x.kind === "card" ? ` ${x.number}` : ""}${[x.lang !== "en" && LANGS[x.lang], versionLabel(x)].filter(Boolean).map((t) => ` (${t})`).join("")}: ${worthText(x)}${x.qty > 1 ? " each" : ""}`;
  return [
    `We looked ${one ? "this" : "these"} up for you. From your photos, ${one ? "it's" : "they come to"} about ${lotText(post)} if ${one ? "it's" : "they're"} in good condition.${note ? ` That's ${note[0].toLowerCase()}${note.slice(1)}.` : ""}`,
    `${post.items.length > top.length ? "The ones to look after:" : one ? "" : "What we found:"}\n${top.map(line).join("\n")}`.trim(),
    link && `${one ? "More on it" : "Every card, with its price"}: ${link}`,
    `Prices are what they've sold for on eBay UK, postage included.${own ? " A * is our own estimate." : ""}${one ? "" : " Selling the lot in one go usually brings less."}${post.buying ? ` ${WE_BUY}` : ""}`
  ].filter(Boolean).join("\n\n");
}
