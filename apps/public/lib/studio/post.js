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

export const MAX_ITEMS = 60;
export const SHAPES = { portrait: [1080, 1350], square: [1080, 1080], story: [1080, 1920], landscape: [1200, 675] };
export const SHAPE_LABELS = { portrait: "Feed", square: "Square", story: "Story", landscape: "X" };
export const PER_PAGE = [15, 12, 9, 8, 6, 4, 1];

/** Where the prices came from. One per post: a UK sale and a European average are different answers. */
export const BASES = {
  guide: { label: "Cardmarket average", line: (items) => `Cardmarket averages in pounds, ${items.every((x) => x.kind === "sealed") ? "sealed" : items.some((x) => x.kind === "sealed") ? "all copies" : "all conditions"}` },
  sold: { label: "eBay UK sold", line: () => "eBay UK sold prices, ungraded" },
  psa10: { label: "PSA 10, eBay sold", line: () => "eBay sold prices, PSA 10" },
  typed: { label: "I'll type them", line: (_items, post) => post.source || "" }
};
export const UNDER = { auto: "Set or number", number: "Number", set: "Set", month: "30-day move", none: "Nothing" };

const text = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const pence = (v) => (Number.isInteger(v) && v > 0 && v < 1e9 ? v : null);
const day = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : null);
const oneOf = (v, set, fallback) => (Object.hasOwn(set, v) ? v : fallback);

/** The end of the web address: short, lower case, typeable off a phone. */
export const codeFrom = (title) => slugify(title).slice(0, 32).replace(/-+$/, "");
export const isCode = (v) => typeof v === "string" && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length >= 2 && v.length <= 32;

/**
 * A draft off the wire, with everything we didn't ask for left behind.
 * `known` is Map(id -> item) from our own table: names' defaults, pictures and
 * guide prices come from there, never from the browser.
 */
export function cleanPost(raw, known) {
  const r = raw && typeof raw === "object" ? raw : {};
  const basis = oneOf(r.basis, BASES, "guide");
  const seen = new Set();
  const items = (Array.isArray(r.items) ? r.items : []).slice(0, MAX_ITEMS * 2).flatMap((x) => {
    const it = known.get(Number(x?.id));
    if (!it || seen.has(it.id)) return [];
    seen.add(it.id);
    const prices = { guide: it.pence, sold: pence(x.sold), psa10: pence(x.psa10), typed: pence(x.typed) };
    return [{
      id: it.id, kind: it.kind, sealedType: it.sealedType || null, lang: it.lang, q: it.q, number: it.number, set: it.set, setSlug: it.setSlug, image: it.image, month: it.month, listed: it.lowPence != null,
      name: text(x.name, 48) || it.name, pence: prices[basis], sales: basis === "psa10" || basis === "sold" ? pence(x.sales) : null, at: basis === "guide" ? it.asOf : day(x.at)
    }];
  }).slice(0, MAX_ITEMS);
  return {
    title: text(r.title, 60), subtitle: text(r.subtitle, 90), basis, source: text(r.source, 60), items,
    per: PER_PAGE.includes(r.per) ? r.per : 15, dark: r.dark === true, rank: r.rank !== false, qr: r.qr !== false, tilt: r.tilt !== false,
    under: oneOf(r.under, UNDER, "auto"), asOf: /^\d{4}-\d{2}-\d{2}$/.test(r.asOf || "") ? r.asOf : null,
    code: isCode(r.code) ? r.code : null, feedAt: Number.isFinite(Date.parse(r.feedAt || "")) ? new Date(r.feedAt).toISOString() : null
  };
}

/** What stops a post going out, and what is worth a second look. */
export function problems(post) {
  const stop = [], look = [];
  if (!post.title) stop.push("It needs a title.");
  if (!post.items.length) stop.push("It has no cards yet.");
  const bare = post.items.filter((x) => !x.pence);
  if (bare.length) stop.push(`No ${BASES[post.basis].label === BASES.typed.label ? "price typed" : `${BASES[post.basis].label} price`} for ${names(bare)}.`);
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
  const thin = post.items.filter((x) => x.sales && x.sales < 3);
  if (thin.length) look.push(`Fewer than three sales behind ${names(thin)}.`);
  return { stop, look };
}
function names(items) {
  const some = items.slice(0, 3).map((x) => x.name);
  return items.length > 3 ? `${some.join(", ")} and ${items.length - 3} more` : some.length > 1 ? `${some.slice(0, -1).join(", ")} and ${some.at(-1)}` : some[0];
}

export const pagesOf = (post) => Array.from({ length: Math.max(1, Math.ceil(post.items.length / post.per)) }, (_, i) => post.items.slice(i * post.per, (i + 1) * post.per));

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
  if (item.kind !== "sealed") return item.name;
  const all = post.items.filter((x) => x.kind === "sealed");
  const cut = (re) => { const left = item.name.replace(re, "").replace(/\s{2,}/g, " ").replace(/^[\s:-]+|[\s:-]+$/g, ""); return left.length > 1 ? left : null; };
  const tail = { "elite-trainer-box": /\bElite Trainer Box\b/i, "booster-box": /\bBooster Box\b/i, "booster-bundle": /\bBooster Bundle\b/i, booster: /\bBooster( Pack)?$/i }[item.sealedType];
  if (tail && all.length === post.items.length && all.every((x) => x.sealedType === item.sealedType)) return cut(tail) || item.name;
  if (item.set && post.items.every((x) => x.set === item.set) && item.name.startsWith(item.set)) return cut(new RegExp(`^${item.set.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)) || item.name;
  return item.name;
}

export const basisLine = (post) => BASES[post.basis].line(post.items, post);
/** A picture's address, with the version in it, so an edit is never served from a cache. */
export const picturePath = (post, shape = "portrait", page = 1) => `/p/${post.code}/${shape}/${page}.png?v=${Date.parse(post.updatedAt) || 0}`;
export const linkFor = (post) => (post.code ? `lastcomp.co.uk/p/${post.code}` : "lastcomp.co.uk");

const TAGS = "#pokemontcg #pokemoncards #pokemoncommunity #tcguk #pokemoncollector";
/** The words to go with it. The link is typed out because Instagram won't make one tappable. */
export function captions(post) {
  const line = (x, i) => `${post.rank ? `${i + 1}. ` : ""}${x.name}${x.number && x.kind === "card" ? ` ${x.number}` : ""}${x.lang !== "en" ? ` (${LANGS[x.lang] || x.lang})` : ""}: ${money(x.pence)}`;
  const lines = post.items.map(line);
  const basis = `${basisLine(post)}, ${longDate(post.asOf)}.`;
  const head = [post.title, post.subtitle].filter(Boolean).join(". ");
  let n = Math.min(lines.length, 10);
  const x = () => `${head}\n\n${lines.slice(0, n).join("\n")}\n\n${basis}`;
  while (n > 1 && [...x()].length > 280) n--;
  // Only the guide is refreshed every day; a looked-up price stays as it was.
  const daily = post.basis === "guide";
  const long = lines.length > 30 ? [...lines.slice(0, 30), `and ${lines.length - 30} more on the full list`] : lines;
  return {
    instagram: `${head}\n\n${daily ? "See the full list with today's prices" : "See the full list, and look up any card,"} at ${linkFor(post)} (link in bio)\n\n${long.join("\n")}\n\nPrices: ${basis} Past prices, not advice.\n\n${TAGS}`,
    x: x().slice(0, 280),
    reply: `${daily ? "Every one on the list, with today's prices" : "Every one on the list, and what it sells for"}: https://${linkFor(post)}`,
    alt: `${head}. ${lines.slice(0, 15).join("; ")}. ${basis}`.slice(0, 1000)
  };
}

export default { cleanPost, problems, pagesOf, layout, captions };
