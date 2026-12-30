/**
 * Last Comp's articles: which there are, and which may be seen.
 *
 * One file an article, beside this one, and a line in ALL. An article goes live
 * by itself on its date, but only with a named writer (`by`) and the name of
 * the person who read it (`approved`). Missing either, or early, it is a draft:
 * the page shows it to a device signed in to the Studio and is a 404 to
 * everybody else, and nothing links to it.
 *
 * RULES, held by scripts/check-articles.mjs. Every figure is written in the
 * file with the day it was read, never looked up as the page draws, so the
 * words around it can't come to disagree with it. Name the market beside a
 * price. No eBay links: send people to the card page. A mistake is put right in
 * the text and said in `corrections`, with its date.
 *
 * THE WORDS. A block is a string (a paragraph), { h }, { list }, { table } or
 * { looks }, which is close-ups of cards. In any of them **bold** and [a link](/sets).
 */
import { ukDay } from "../upcoming.js";
import foundYourOldCards from "./found-your-old-pokemon-cards.js";

export const ALL = [foundYourOldCards];

export const isLive = (a, now) => Boolean(a.by && a.approved) && ukDay(now) >= a.date;
/** Newest first. `drafts` only for somebody signed in to the Studio. */
export const listArticles = ({ now, drafts = false, from = ALL } = {}) =>
  from.filter((a) => drafts || isLive(a, now)).sort((a, b) => b.date.localeCompare(a.date));
export const findArticle = (slug, opts) => listArticles(opts).find((a) => a.slug === slug) || null;
export const articlePath = (a) => `/articles/${a.slug}`;

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*/g;
/** "a **b** [c](/d)" as [{ text }, { text, bold }, { text, href }]. */
export function inline(text) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(LINK)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    out.push(m[3] ? { text: m[3], bold: true } : { text: m[1], href: m[2] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** Every piece of writing in an article, for the links in it and for the check. */
export const textsOf = (a) => [a.title, a.standfirst, ...a.body.flatMap((b) => typeof b === "string" ? [b] : b.h ? [b.h] : b.list || (b.table ? [...b.table.head, ...b.table.rows.flat()] : b.looks.map((l) => l.says))), ...(a.notes || [])];
export const linksOf = (a) => textsOf(a).flatMap(inline).map((t) => t.href).filter(Boolean);

/** Live articles that link to this card, or name this set. */
export function articlesAbout({ q, set } = {}, opts) {
  const card = q && `/card/${encodeURIComponent(q)}`;
  return listArticles(opts).filter((a) => (card && linksOf(a).includes(card)) || (set && a.sets?.includes(set)));
}
