/** Turn a draft from the browser into a post, with names, pictures and guide prices read from our own table. */
import { loadItemsById } from "../market/items.js";
import { MAX_ITEMS, cleanPost } from "./post.js";

export async function resolvePost(raw) {
  const ids = [...new Set((Array.isArray(raw?.items) ? raw.items : []).map((x) => Number(x?.id)).filter((n) => Number.isSafeInteger(n) && n > 0))].slice(0, MAX_ITEMS);
  const rows = ids.length ? await loadItemsById(ids) : [];
  if (!rows) return null;
  const post = cleanPost(raw, new Map(rows.map((r) => [r.id, r])));
  // Something that lost its price overnight is said out loud, never dropped.
  post.lost = ids.length - rows.length;
  // As old as its oldest price, so fixing a typo next month doesn't make old prices new.
  const today = new Date().toISOString().slice(0, 10);
  post.asOf = post.items.map((x) => (x.at && x.at < today ? x.at : today)).sort()[0] || today;
  return post;
}
