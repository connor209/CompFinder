/**
 * A post made in the Studio: what it holds, how it is laid out and what it
 * says. Pure, so the picture, the page it leads to and the captions all come
 * from one object and cannot disagree.
 *
 * WHAT A POST NEVER HAS: an eBay link, which would make it an advert; a figure
 * without its date or where it came from; two kinds of price in one list; a
 * prediction; or a set's logo.
 */
import { slugify } from "../slug.js";
import { longDate, money, pctText } from "../market/format.js";
import { LANGS } from "../market/items-shared.js";
import { byWorth, cleanLot, cleanWorth, comment, lotNote, lotText, nameOf, worthOf, worthText } from "./worth.js";
import { versionLabel, versionOf } from "./versions.js";

export const MAX_ITEMS = 60;
export const SHAPES = { portrait: [1080, 1350], square: [1080, 1080], story: [1080, 1920], landscape: [1200, 675] };
/**
 * What Instagram trims off each side of a shape. It shows posts in 3:4 frames
 * and enlarges a 4:5 picture until it fills one, so a feed post loses 34px a
 * side. The file stays 4:5, the tallest Meta's posting API takes; nothing that
 * matters goes in the strip.
 */
export const sideTrim = ([w, h]) => (w * 5 === h * 4 ? Math.ceil((w - h * 3 / 4) / 2) : 0);
export const SHAPE_LABELS = { portrait: "Feed", square: "Square", story: "Story", landscape: "X" };
export const PER_PAGE = [15, 12, 9, 8, 6, 4, 1];

/** Where the prices came from. One per post: a UK sale and a European average are different answers. */
export const BASES = {
  guide: { label: "Cardmarket average", line: (items) => `Cardmarket averages in pounds, ${items.every((x) => x.kind === "sealed") ? "sealed" : items.some((x) => x.kind === "sealed") ? "all copies" : "all conditions"}` },
  sold: { label: "eBay UK sold", line: () => "eBay UK sold prices, ungraded" },
  psa10: { label: "PSA 10, eBay sold", line: () => "eBay sold prices, PSA 10" },
  typed: { label: "I'll type them", line: (_items, post) => post.source || "" }
};

/**
 * The kinds of post. A post saved before these existed has no format, and is a
 * list. `max` is how many it can hold; `needs` is an exact number.
 */
export const FORMATS = {
  grid: { label: "List", hint: "Up to 15 on each picture.", max: MAX_ITEMS },
  spotlight: { label: "Spotlight", hint: "One card, big, with its price and facts.", max: 1, needs: 1 },
  versus: { label: "This or that", hint: "Two side by side: which would you rather have?", max: 2, needs: 2 },
  guess: { label: "Guess the price", hint: "The first picture hides the prices, the next one shows them. The order is mixed, so it gives nothing away.", max: MAX_ITEMS },
  swing: { label: "Then and now", hint: "A swipe set: a cover, one card a picture with its old price and today's, and your address to finish.", max: 8 },
  budget: { label: "What £X buys", hint: "A list that fits a budget, with the total on it.", max: 15 },
  worth: { label: "What’s it worth?", hint: "Somebody’s pile of cards, priced for them. One picture to reply with, and a page with every card on it.", max: MAX_ITEMS }
};
export const formatOf = (post) => (Object.hasOwn(FORMATS, post?.format) ? post.format : "grid");
/** Numbers help on a list, and give people something to answer with when they guess. */
export const numbered = (post) => !!post.rank && post.items.length > 1 && ["grid", "guess"].includes(formatOf(post));
/** What "then" is: the highest or the lowest price in the last 120 days. */
export const FROM = { high: "Highest price", low: "Lowest price" };
/** How far a card has come since then, or null. */
export const swingPct = (x) => (x.then?.pence && x.pence ? x.pence / x.then.pence - 1 : null);
/** "Down as much as 41%", off whichever moved most. */
export function swingLine(post) {
  const all = post.items.map(swingPct).filter((v) => v != null), up = post.from === "low";
  if (!all.length) return "";
  const most = Math.abs(Math.round((up ? Math.max(...all) : Math.min(...all)) * 100));
  return `${up ? "Up" : "Down"} ${all.length > 1 ? "as much as " : ""}${most}%`;
}
export const totalOf = (post) => post.items.reduce((n, x) => n + (x.pence || 0), 0);
/** To the penny. For a post with a total on it, where rounded prices wouldn't add up. */
export const exact = (p) => `£${(p / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** One card's price as this post shows it. */
export const itemPrice = (x, post) => (formatOf(post) === "worth" ? worthText(x) : priceText(x.pence, post));
export const priceText = (p, post) => (p != null && formatOf(post) === "budget" ? exact(p) : money(p));
/** £50, or £49.50 when there are pennies. */
export const pounds = (p) => (p % 100 ? exact(p) : `£${(p / 100).toLocaleString("en-GB")}`);
export const budgetTitle = (p) => `What ${pounds(p)} buys`;

export const UNDER = { auto: "Set or number", number: "Number", set: "Set", month: "30-day move", none: "Nothing" };

/** How far each card leans, in degrees, in turn. */
export const LEAN = [-3, 2, -2, 3, -2.5, 2.5, -2];

const text = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const pence = (v) => (Number.isInteger(v) && v > 0 && v < 1e9 ? v : null);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : null);
const oneOf = (v, set, fallback) => (Object.hasOwn(set, v) ? v : fallback);

/** The end of the web address: short, lower case, typeable off a phone. */
export const codeFrom = (title) => slugify(title).slice(0, 32).replace(/-+$/, "");
/** The address a post gets if nobody types one. The set titles would all be the same, and long. */
export function codeFor(post) {
  const format = formatOf(post), [a, b] = post.items || [];
  if (format === "versus" && a && b && /^which would you/i.test(post.title)) { const both = `${slugify(a.name)}-or-${slugify(b.name)}`; return both.length <= 32 ? both : "this-or-that"; }
  if (format === "guess" && /^guess the price$/i.test(post.title)) return codeFrom(post.subtitle ? `guess ${post.subtitle}` : "guess the price");
  // Named after the best card in it: every one has the same title.
  if (format === "worth") return codeFrom(`worth ${byWorth(post.items || [])[0]?.name || "a look"}`);
  return codeFrom(post.title);
}
export const isCode = (v) => typeof v === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length >= 2 && v.length <= 32;

/**
 * A draft off the wire, with everything we didn't ask for left behind.
 * `known` is Map(id -> item) from our own table: names' defaults, pictures and
 * guide prices come from there, never from the browser.
 */
export function cleanPost(raw, known) {
  const r = raw && typeof raw === "object" ? raw : {};
  const format = formatOf(r), basis = format === "swing" ? "guide" : format === "worth" ? "sold" : oneOf(r.basis, BASES, "guide"), from = oneOf(r.from, FROM, "high");
  const seen = new Set();
  const items = (Array.isArray(r.items) ? r.items : []).slice(0, MAX_ITEMS * 2).flatMap((x) => {
    const it = known.get(Number(x?.id));
    if (!it || seen.has(it.id)) return [];
    seen.add(it.id);
    const prices = { guide: it.pence, sold: pence(x.sold), psa10: pence(x.psa10), typed: pence(x.typed) };
    return [{
      id: it.id, kind: it.kind, sealedType: it.sealedType || null, lang: it.lang, q: it.q, number: it.number, set: it.set, setSlug: it.setSlug, image: it.image, month: it.month, listed: it.lowPence != null,
      name: text(x.name, 48) || it.name, pence: prices[basis], sales: basis === "psa10" || basis === "sold" ? pence(x.sales) : null, at: basis === "guide" ? it.asOf : day(x.at),
      ...(format === "worth" ? worthItem(x) : {}),
      ...(format === "swing" ? { then: it.swings === undefined ? undefined : it.swings?.[from] || null } : {}),
      ...(format === "spotlight" ? { artist: it.artist || null, rarity: it.rarity || null, released: it.released || null } : {})
    }];
  }).slice(0, MAX_ITEMS);
  return {
    format, ...(format === "budget" ? { budget: pence(r.budget) } : {}), ...(format === "swing" ? { from } : {}), ...(format === "worth" ? cleanLot(r) : {}),
    title: text(r.title, 60), subtitle: text(r.subtitle, 90), basis, source: text(r.source, 60), items,
    per: PER_PAGE.includes(r.per) ? r.per : 15, dark: r.dark === true, rank: r.rank !== false, qr: r.qr !== false, tilt: r.tilt !== false,
    under: oneOf(r.under, UNDER, "auto"), asOf: /^\d{4}-\d{2}-\d{2}$/.test(r.asOf || "") ? r.asOf : null,
    code: isCode(r.code) ? r.code : null, feedAt: format !== "worth" && Number.isFinite(Date.parse(r.feedAt || "")) ? new Date(r.feedAt).toISOString() : null
  };
}

/** A card on somebody's pile: which copy it is, how many, and its price or range. */
export function worthItem(x) {
  const w = { version: versionOf(x), ...cleanWorth(x) }, { pence: p, low, high, own } = worthOf(w);
  return { ...w, pence: p, low, high, own };
}

/** What stops a post going out, and what is worth a second look. */
export function problems(post) {
  const stop = [], look = [];
  if (!post.title) stop.push("It needs a title.");
  if (!post.items.length) stop.push("It has no cards yet.");
  const format = formatOf(post), { max, needs } = FORMATS[format], n = post.items.length;
  if (needs && n && n < needs) stop.push("It needs two to choose between. Add one more.");
  else if (n > max) stop.push(`${FORMATS[format].label} holds ${max === 1 ? "one" : max === 2 ? "two" : max}. Take ${n - max} off.`);
  if (format === "budget") {
    const total = totalOf(post);
    if (!post.budget) stop.push("Say how much there is to spend.");
    else if (total > post.budget) stop.push(`It comes to ${exact(total)}, which is ${exact(total - post.budget)} over ${pounds(post.budget)}.`);
    else if (n && total < post.budget * 0.7) look.push(`It only comes to ${exact(total)} of the ${pounds(post.budget)}. There is room for more.`);
    const said = /£([\d,]+(?:\.\d\d)?)/.exec(post.title)?.[1];
    if (post.budget && said && Math.round(parseFloat(said.replace(/,/g, "")) * 100) !== post.budget) look.push(`The title says £${said} but the budget is ${pounds(post.budget)}.`);
  }
  if (format === "swing") {
    const none = post.items.filter((x) => x.then === null);
    if (none.length) stop.push(`Not enough price history for ${names(none)}.`);
    const flat = post.items.filter((x) => { const p = swingPct(x); return p != null && (post.from === "low" ? p : -p) < 0.05; });
    if (flat.length) stop.push(`${names(flat)} ${flat.length === 1 ? "is" : "are"} within 5% of the ${post.from === "low" ? "lowest" : "highest"} price, so there is nothing to show.`);
    if (/all[- ]time|record|ever\b/i.test(`${post.title} ${post.subtitle}`)) stop.push("We only keep 120 days of prices, so it can't say all time, ever or record.");
    if (post.feedAt) look.push("A scheduler only takes the first picture, which is just the cover. Post it by hand.");
  }
  if (format === "guess" && post.feedAt) look.push("A scheduler only takes the first picture, so this would go out without its answers. Post it by hand.");
  const crossed = format === "worth" ? post.items.filter((x) => worthOf(x).crossed) : [];
  if (crossed.length) stop.push(`The range on ${names(crossed)} starts higher than it ends.`);
  const bare = post.items.filter((x) => !x.pence && !crossed.includes(x));
  if (bare.length) stop.push(`No ${BASES[post.basis].label === BASES.typed.label ? "price typed" : `${BASES[post.basis].label} price`} for ${names(bare)}.${format === "worth" ? " Type your own estimate, or take it off." : ""}`);
  if (post.basis === "typed" && !post.source) stop.push("Say where the prices came from.");
  const gone = post.items.filter((x) => x.gone);
  if (gone.length) stop.push(`${names(gone)} ${gone.length === 1 ? "has" : "have"} no price today. Take ${gone.length === 1 ? "it" : "them"} off, or come back tomorrow.`);
  const blank = post.items.filter((x) => !x.image);
  if (blank.length) look.push(`No picture of ${names(blank)}. ${blank.length === 1 ? "It" : "They"} will show as a blank card.`);
  const old = post.basis === "guide" ? post.items.filter((x) => x.listed === false) : [];
  if (old.length) look.push(`Nobody is selling ${names(old)} on Cardmarket right now, so ${old.length === 1 ? "its average" : "their averages"} may rest on a few old sales. Check before you post.`);
  const at = new Map();
  for (const x of post.items) {
    if (x.kind !== "card" || !x.number) continue;
    const key = `${x.lang}|${x.setSlug}|${x.number}`;
    at.set(key, [...(at.get(key) || []), x]);
  }
  for (const same of at.values()) if (same.length > 1) look.push(`${same[0].name} ${same[0].number} is in here ${same.length} times. Probably two printings: check the pictures match.`);
  const thin = post.items.filter((x) => x.sales && x.sales < 3 && !x.own);
  if (thin.length) look.push(`Fewer than three sales behind ${names(thin)}.`);
  return { stop, look };
}
function names(items) {
  const some = items.slice(0, 3).map((x) => x.name);
  return items.length > 3 ? `${some.join(", ")} and ${items.length - 3} more` : some.length > 1 ? `${some.slice(0, -1).join(", ")} and ${some.at(-1)}` : some[0];
}

/** What is on each picture: { items, from, hide }. Guess the price draws every one twice, prices hidden and then shown. */
export function pagesOf(post) {
  const format = formatOf(post), { needs } = FORMATS[format];
  if (format === "swing") {
    const cover = { items: post.items.slice(0, 3), from: 0, hide: false };
    return post.items.length ? [{ ...cover, kind: "cover" }, ...post.items.map((x, i) => ({ items: [x], from: i, hide: false, kind: "one" })), { ...cover, kind: "end" }] : [{ ...cover, kind: "cover" }];
  }
  // One picture is all a comment can hold, so it gets the best of them.
  if (format === "worth") return [{ items: byWorth(post.items).slice(0, post.per), from: 0, hide: false }];
  if (needs) return [{ items: post.items.slice(0, needs), from: 0, hide: false }];
  return Array.from({ length: Math.max(1, Math.ceil(post.items.length / post.per)) }, (_, i) => ({ items: post.items.slice(i * post.per, (i + 1) * post.per), from: i * post.per, hide: false }))
    .flatMap((p) => (format === "guess" ? [{ ...p, hide: true }, p] : [p]));
}

/** What a spotlight says about its card, beyond the price: [label, value]. */
export function factsOf(x, post) {
  return [
    ["Set", x.set], ["Number", x.number],
    // Cardmarket's move, so it never sits beside an eBay price.
    ["Last 30 days", post.basis === "guide" && x.month != null ? pctText(x.month) : null],
    ["Sales behind it", x.sales || null],
    ["Language", x.lang === "en" ? null : LANGS[x.lang] || x.lang], ["Rarity", x.rarity], ["Artist", x.artist], ["Released", x.released && longDate(x.released)]
  ].filter(([, v]) => v).map(([k, v]) => [k, String(v)]);
}

/**
 * The arrangement that makes the pictures biggest in the room there is.
 * `ratio` is width over height of the picture; `words` the height under it.
 */
export function layout(n, w, h, { ratio = 63 / 88, words = 70, gap = 18, max = 620 } = {}) {
  let best = null;
  for (let cols = 1; cols <= Math.min(8, n); cols++) {
    const rows = Math.ceil(n / cols);
    // A last row left mostly empty looks like something failed to load.
    if (rows > 1 && rows * cols - n > cols / 2 && cols > 2) continue;
    const pw = Math.min((w - gap * (cols - 1)) / cols - gap * 0.6, (Math.min(max, (h - gap * (rows - 1)) / rows - words)) * ratio);
    if (pw > 0 && (!best || pw > best.pw)) best = { cols, rows, pw };
  }
  if (!best) return { cols: 1, rows: n, w: 20, h: 28 };
  return { cols: best.cols, rows: best.rows, w: Math.floor(best.pw), h: Math.floor(best.pw / ratio) };
}

/** The line under a card's name. */
export function underLine(item, post) {
  if (formatOf(post) === "swing") return item.then ? `${money(item.then.pence)} on ${longDate(item.then.at)}, ${pctText(swingPct(item))}` : "";
  if (formatOf(post) === "worth") return [versionLabel(item), item.set].filter(Boolean).join(", ");
  if (post.under === "none") return "";
  if (post.under === "month") return item.month == null ? "" : `${pctText(item.month)} in 30 days`;
  if (post.under === "set") return item.set || "";
  if (post.under === "number") return item.number || "";
  // All from one set: the number is what tells them apart. Otherwise the set is.
  const sets = new Set(post.items.map((x) => x.set));
  // A sealed name nearly always starts with its set.
  if (item.kind === "sealed") return sets.size > 1 && item.set && !item.name.startsWith(item.set) ? item.set : "";
  return (sets.size === 1 ? item.number : item.set) || "";
}

/**
 * The name as it's drawn. Sealed names repeat what the title already says
 * ("Furious Fists Elite Trainer Box" twelve times), and there's no room for it.
 */
export function pictureName(item, post) {
  if (formatOf(post) === "worth") return nameOf(item);
  if (item.kind !== "sealed") return item.name;
  const all = post.items.filter((x) => x.kind === "sealed");
  const cut = (re) => { const left = item.name.replace(re, "").replace(/\s{2,}/g, " ").replace(/^[\s:-]+|[\s:-]+$/g, ""); return left.length > 1 ? left : null; };
  const tail = { "elite-trainer-box": /\bElite Trainer Box\b/i, "booster-box": /\bBooster Box\b/i, "booster-bundle": /\bBooster Bundle\b/i, booster: /\bBooster( Pack)?$/i }[item.sealedType];
  if (tail && all.length === post.items.length && all.every((x) => x.sealedType === item.sealedType)) return cut(tail) || item.name;
  if (item.set && post.items.every((x) => x.set === item.set) && item.name.startsWith(item.set)) return cut(new RegExp(`^${item.set.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)) || item.name;
  return item.name;
}

export const basisLine = (post) => BASES[post.basis].line(post.items, post) + (formatOf(post) === "worth" && post.items.some((x) => x.own) ? ". * our own estimate" : "");
/** A picture's address, with the version in it, so an edit is never served from a cache. */
export const picturePath = (post, shape = "portrait", page = 1) => `/p/${post.code}/${shape}/${page}.png?v=${Date.parse(post.updatedAt) || 0}`;
export const linkFor = (post) => (post.code ? `lastcomp.co.uk/p/${post.code}` : "lastcomp.co.uk");

const TAGS = "#pokemontcg #pokemoncards #pokemoncommunity #tcguk #pokemoncollector";
/** The words to go with it. The link is typed out because Instagram won't make one tappable. */
export function captions(post) {
  const format = formatOf(post), link = linkFor(post), hidden = format === "guess";
  // "Today's" is only true of the guide; a looked-up price stays as it was.
  const daily = post.basis === "guide", ranked = format === "grid" ? post.rank : numbered(post);
  const worth = format === "worth", list = worth ? byWorth(post.items) : post.items;
  const what = (x, i) => `${ranked ? `${i + 1}. ` : ""}${worth ? nameOf(x) : x.name}${x.number && x.kind === "card" ? ` ${x.number}` : ""}${x.lang !== "en" ? ` (${LANGS[x.lang] || x.lang})` : ""}${worth && versionLabel(x) ? ` (${versionLabel(x)})` : ""}`;
  const priced = list.map((x, i) => `${what(x, i)}: ${x.then ? `${money(x.then.pence)} on ${longDate(x.then.at)}, now ` : ""}${itemPrice(x, post)}${worth && x.qty > 1 ? " each" : ""}${x.then ? ` (${pctText(swingPct(x))})` : ""}`);
  const lines = hidden ? post.items.map(what) : priced;
  const basis = `${basisLine(post)}, ${longDate(post.asOf)}.`;
  const sentences = (parts) => parts.filter(Boolean).join(". ").replace(/([?!])\./g, "$1");
  const head = sentences([post.title, post.subtitle]);
  const n = lines.length;
  const total = format === "budget" ? `${n === 1 ? "It comes" : `All ${n} come`} to ${exact(totalOf(post))}.` : worth ? `Estimated market value: ${lotText(post)}${lotNote(post) ? `. ${lotNote(post)}` : ""}.` : "";
  const facts = format === "spotlight" && n ? factsOf(post.items[0], post).map(([k, v]) => `${k}: ${v}`) : [];
  // What to say under the list, and what is waiting at the address.
  const ask = { versus: "Left or right? Say which in the comments.", guess: "Put your guesses in the comments, then swipe for the answers.", swing: "Holding, buying or selling? Say which in the comments." }[format] || total;
  const there = {
    grid: daily ? "See the full list with today's prices at" : "See the full list, and look up any card, at",
    spotlight: daily ? "See today's price, and look up any card, at" : "See more on it, and look up any card, at",
    versus: daily ? "See both with today's prices at" : "See both, and look up any card, at",
    guess: "The prices are all showing on this page, so guess first:",
    swing: "See them all with today's prices at",
    budget: daily ? "See the full list with today's prices at" : "See the full list, and look up any card, at",
    worth: "See every card and its price at"
  }[format];
  const reply = {
    grid: daily ? "Every one on the list, with today's prices" : "Every one on the list, and what it sells for",
    spotlight: daily ? "Today's price" : "More on this one",
    versus: daily ? "Both of them, with today's prices" : "Both of them, and what they sell for",
    guess: "The answers",
    swing: "All of them, with today's prices"
  };
  const xAsk = format === "guess" ? "Answers in the next picture." : format === "versus" ? "Left or right?" : ask;
  let some = Math.min(n, 10);
  const x = () => [head, lines.slice(0, some).join("\n"), [xAsk, basis].filter(Boolean).join("\n")].filter(Boolean).join("\n\n");
  while (some > 1 && [...x()].length > 280) some--;
  const long = n > 30 ? [...lines.slice(0, 30), `and ${n - 30} more on the full list`] : lines;
  const words = [...long, ...(facts.length ? ["", ...facts] : [])].join("\n");
  const picture = (list) => sentences([head, list.slice(0, 15).join("; "), total.slice(0, -1), basis]).slice(0, 1000);
  return {
    instagram: `${head}\n\n${there} ${link} (link in bio)\n\n${words}${ask ? `\n\n${ask}` : ""}\n\nPrices: ${basis} Past prices, not advice.\n\n${TAGS}`,
    x: x().slice(0, 280),
    reply: `${reply[format] || reply.grid}: https://${link}`,
    // Somebody using a screen reader gets to guess too.
    alt: hidden ? picture([...lines, "Prices hidden"]) : picture(lines),
    ...(hidden ? { answers: picture(priced) } : {}),
    ...(worth ? { comment: comment(post, post.code ? `https://${link}` : null), plain: comment(post, null) } : {})
  };
}

export default { cleanPost, problems, pagesOf, layout, captions };
