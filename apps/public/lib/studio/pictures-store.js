/**
 * Pictures added by hand: the only file in the site that names hand_pictures
 * (migration 057). Server only.
 *
 * A picture goes straight onto every table a page reads one from, so it shows
 * at once, and hand_pictures is what the morning job puts it back from.
 */
import { createServiceClient } from "../supabase.js";
import { loadItems, loadItemsById } from "../market/items.js";
import { loadArt } from "./art.js";
import { PAGE, pictureFrom, pictureOnPage } from "./pictures.js";

const PENDING = "Adding pictures needs migration 057 to be run in Supabase.";
const missing = (e) => /PGRST205|42P01|does not exist|could not find the table/i.test(`${e?.code} ${e?.message}`);
const say = (e) => { if (missing(e)) return PENDING; console.error("pictures:", e?.message); return "That didn't save. Try again in a moment."; };

/** { rows, total, added }, or { error }. */
export async function loadPictures({ kind, lang, q, all, page = 1 } = {}) {
  try {
    const [found, added] = await Promise.all([
      loadItems({ kind, lang, q, noPicture: !all, page, size: PAGE }),
      createServiceClient().from("hand_pictures").select("id,added_at", { count: "exact" }).order("added_at", { ascending: false }).order("id").limit(12)
    ]);
    if (added.error) return { error: say(added.error) };
    if (!found) return { error: "The card list can't be read just now. Try again in a moment." };
    const mine = added.data.length ? await loadItemsById(added.data.map((r) => Number(r.id))) : [];
    return { ...found, added: { rows: mine || [], total: added.count || 0 } };
  } catch (err) { return { error: say(err) }; }
}

/** What a pasted link leads to, once we know it really is a picture: { url } or { error }. */
export async function lookAt(text) {
  const got = pictureFrom(text);
  if (got.error) return got;
  let url = got.url;
  if (got.page) {
    try {
      const res = await fetch(got.page, { signal: AbortSignal.timeout(8000), redirect: "error" });
      url = res.ok ? pictureOnPage(await res.text()) : null;
    } catch { url = null; }
    if (!url) return { error: "That page wouldn't give us its picture. Copy the picture's own address instead." };
  }
  return (await loadArt(url, 600)) ? { url } : { error: "There's no picture at that address. Check the link opens on the right card." };
}

/** Every table a page reads a picture from. post_items is first: it is the one the Studio shows. */
async function put(db, id, image) {
  for (const [table, key, col] of [["post_items", "id", "image"], ["market_cards", "cardmarket_id", "image"], ["card_catalog", "cardmarket_id", "image_small"]]) {
    const { error } = await db.from(table).update({ [col]: image }).eq(key, id);
    if (error) throw error;
  }
}

export async function addPicture(id, text) {
  const item = (await loadItemsById([id]))?.[0];
  if (!item) return { error: "That one isn't on our list any more." };
  const got = await lookAt(text);
  if (got.error) return got;
  try {
    const db = createServiceClient();
    const had = await db.from("hand_pictures").select("was").eq("id", id).maybeSingle();
    if (had.error) throw had.error;
    const { error } = await db.from("hand_pictures").upsert({ id, image: got.url, was: had.data ? had.data.was : item.image, added_at: new Date().toISOString() });
    if (error) throw error;
    await put(db, id, got.url);
    return { url: got.url };
  } catch (err) { return { error: say(err) }; }
}

/** Back to whatever it had before. The row goes last, so a failure part way can be tried again. */
export async function removePicture(id) {
  try {
    const db = createServiceClient();
    const { data, error } = await db.from("hand_pictures").select("was").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!data) return { ok: true };
    await put(db, id, data.was);
    const gone = await db.from("hand_pictures").delete().eq("id", id);
    if (gone.error) throw gone.error;
    return { ok: true };
  } catch (err) { return { error: say(err) }; }
}
