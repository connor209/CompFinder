/**
 * How many times each kind of page was opened, one number a day (migration 065).
 *
 * Counted on our server as a page is asked for, so there is no script on the
 * page and nothing is read from or kept on the visitor's device. What is kept
 * is a day, a kind of page and a number. Never which card, never who, and the
 * privacy page says exactly that: a field added here is a change to that page.
 *
 * It counts pages opened from outside, or reloaded. Moving about inside the
 * site doesn't ask for a whole page, so it isn't in the figure.
 */
const KINDS = {
  "": "home", card: "card", set: "set", sets: "sets", pokemon: "pokemon", market: "market", artist: "market", sealed: "sealed", item: "sealed",
  japanese: "japanese", grading: "grading", play: "play", receipts: "receipts", wishlist: "wishlist", collection: "collection", links: "links", articles: "articles", p: "post"
};
/** In plain words, for the morning message. */
export const WORDS = {
  home: "front page", card: "card pages", set: "set pages", sets: "list of sets", pokemon: "Pokémon pages", market: "market pages", sealed: "sealed pages",
  japanese: "Japanese cards", grading: "worth grading", play: "Higher or Lower", receipts: "the receipts", wishlist: "wishlist", collection: "collection", links: "the bio link", articles: "articles", post: "post pages"
};

/** Null for anything that isn't a page we count: pictures, the Studio, privacy, made-up addresses. */
export function pageKind(pathname) {
  const [first = "", second, ...rest] = String(pathname || "").split("/").filter(Boolean);
  if (/\.(png|xml|txt|ico|json)$/.test(pathname) || !Object.hasOwn(KINDS, first)) return null;
  const kind = KINDS[first];
  if (kind !== "post") return { kind, key: "" };
  return !rest.length && /^[a-z0-9-]{1,80}$/.test(second || "") ? { kind, key: second } : null;
}

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|headless|lighthouse|monitor|fetch/i;

/** A person's browser opening a whole page. Known robots, prefetches and page parts aren't. */
export function countable({ method, headers }) {
  const h = (k) => headers.get(k) || "";
  if (method !== "GET" || h("rsc") || h("next-router-prefetch") || /prefetch|prerender/i.test(h("sec-purpose") + h("purpose"))) return false;
  if (!h("user-agent") || BOT.test(h("user-agent"))) return false;
  return h("sec-fetch-dest") ? h("sec-fetch-dest") === "document" : h("accept").includes("text/html");
}

/** Never throws and never holds a page up: a lost count is only a lost count. */
export async function countPage(pathname, env = process.env, send = fetch) {
  const page = pageKind(pathname), url = env.NEXT_PUBLIC_SUPABASE_URL, key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (env.VERCEL_ENV !== "production" || !page || !url || !key) return false;
  try {
    const r = await send(`${url}/rest/v1/rpc/count_page`, { method: "POST", signal: AbortSignal.timeout(3000),
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_kind: page.kind, p_key: page.key }) });
    return r.ok;
  } catch { return false; }
}
