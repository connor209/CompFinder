/**
 * Reads behind the set pages. Every price here is already paid for: nothing in
 * this file can spend a SoldComps request.
 */
import { createPublicClient, createServiceClient } from "./supabase.js";
import { NONE } from "./ranked-cards.js";
import { setBoard } from "./set-board.js";

/** post_facets: 1 is the Studio's menus, 2 every Pokémon, 3 the sets with a ranking, 4 the cards ranked, 5 the Higher or Lower games, 6 the front page's chart, 7 when kept prices were last worked out again, 8 /grading and /receipts. */
export const SETS_ROW = 3, RANKED_ROW = 4, PLAY_ROW = 5, CHART_ROW = 6, REWORK_ROW = 7, PUBLISHED_ROW = 8;
/** The tracker's look at a card, with how many of its sales were kept. */
export const LOOK_COLUMNS = "id,pence,used,uk_pence,uk_used,looked_at,sold_sales(count)";
export const lookOf = (r) => ({ ...r, id: Number(r.id), kept: r.sold_sales?.[0]?.count ?? null });

/** One set's ranking, or null when we have no cards by that name. Throws when it can't be read: that isn't "no such set". */
export async function loadSetBoard(slug) {
  const { data, error } = await createPublicClient().from("post_items").select("id,q,name,number,set_name,released,rarity,image,pence")
    .eq("kind", "card").eq("lang", "en").eq("set_slug", slug).not("q", "is", null).order("pence", { ascending: false }).order("id").limit(1000);
  if (error) throw new Error(`set ${slug}: ${error.message}`);
  if (!data.length) return null;
  const db = createServiceClient(), looks = new Map(), ids = data.map((r) => Number(r.id));
  const parts = await Promise.all(Array.from({ length: Math.ceil(ids.length / 150) }, (_, i) => db.from("sold_cards").select(LOOK_COLUMNS).in("id", ids.slice(i * 150, i * 150 + 150))));
  for (const p of parts) {
    if (p.error) throw new Error(`set ${slug} prices: ${p.error.message}`);
    for (const r of p.data) looks.set(Number(r.id), lookOf(r));
  }
  return { slug, name: data[0].set_name, released: data[0].released, ...setBoard(data.map((r) => ({ ...r, id: Number(r.id) })), looks) };
}

/** Every card a set page has ranked (lib/ranked-cards.js). None before the morning job has written it; throws when it can't be read. */
export async function loadRankedCards() {
  const { data, error } = await createPublicClient().from("post_facets").select("payload").eq("id", RANKED_ROW).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.payload || NONE;
}

/** What the published cards' sales come to, for /grading and /receipts, or null before the morning job has written it. Throws when it can't be read. */
export async function loadPublishedSums() {
  const { data, error } = await createPublicClient().from("post_facets").select("payload").eq("id", PUBLISHED_ROW).maybeSingle();
  if (error) throw new Error(`published cards: ${error.message}`);
  return data?.payload || null;
}

/** The front page's chart, or null before the morning job has written it. Throws when it can't be read. */
export async function loadSoldBoards() {
  const { data, error } = await createPublicClient().from("post_facets").select("payload").eq("id", CHART_ROW).maybeSingle();
  if (error) throw new Error(`front page chart: ${error.message}`);
  return data?.payload || null;
}

/** Every set with a ranking, most valuable first, or null before the morning job has written it. */
export async function loadSetIndex() {
  try {
    const { data, error } = await createPublicClient().from("post_facets").select("payload").eq("id", SETS_ROW).maybeSingle();
    if (error) { console.error("set index:", error.message); return null; }
    return data?.payload?.sets?.length ? data.payload : null;
  } catch (err) { console.error("set index:", err?.message); return null; }
}
