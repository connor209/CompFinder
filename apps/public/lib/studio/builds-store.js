/**
 * Price builds and the eBay prices they bring back: the only file in the site
 * that names sold_builds or sold_cards (migrations 054 to 056). Server only,
 * and nothing here can spend a SoldComps request: the morning job does that.
 */
import { createServiceClient } from "../supabase.js";
import { DAILY_LIMIT, FLOORS, FRESH_DAYS, cleanBuild, eraOf, progressOf, rankCards, rawOnly } from "./builds.js";

const PENDING = "Price builds need migration 055 to be run in Supabase.";
const missing = (e) => /PGRST20[45]|42P01|42703|does not exist|could not find/i.test(`${e?.code} ${e?.message}`);
const say = (e) => (missing(e) ? (/per_set/.test(e?.message) ? "Taking only the most expensive cards of each set needs migration 056 to be run in Supabase." : PENDING) : "That didn't save. Try again in a moment.");

/** Every row, a thousand at a time, in a fixed order so none is missed. */
async function every(query) {
  const first = await query().range(0, 999);
  if (first.error) throw first.error;
  const more = await Promise.all(Array.from({ length: Math.max(0, Math.ceil((first.count || 0) / 1000) - 1) }, (_, i) => query().range((i + 1) * 1000, (i + 2) * 1000 - 1)));
  const bad = more.find((r) => r.error);
  if (bad) throw bad.error;
  return [first, ...more].flatMap((r) => r.data);
}
const cardsIn = (db) => every(() => db.from("post_items").select("id,q,set_slug,set_name,released,pence", { count: "exact" }).eq("kind", "card").eq("lang", "en").not("q", "is", null).gte("pence", FLOORS[0]).order("id"));

function setsOf(cards) {
  const sets = new Map();
  for (const c of cards) {
    if (!c.set_slug) continue;
    if (!sets.has(c.set_slug)) sets.set(c.set_slug, { slug: c.set_slug, name: c.set_name, released: c.released, era: eraOf(c.released), n: FLOORS.map(() => 0) });
    const s = sets.get(c.set_slug);
    FLOORS.forEach((f, i) => { if (c.pence >= f) s.n[i]++; });
  }
  return [...sets.values()].sort((a, b) => String(b.released || "").localeCompare(String(a.released || "")) || a.name.localeCompare(b.name));
}

/** The whole Builds screen: { builds, sets, today }, or { error }. */
export async function loadBuilds() {
  try {
    const db = createServiceClient();
    const [cards, looks, builds] = await Promise.all([
      cardsIn(db),
      every(() => db.from("sold_cards").select("id,pence,looked_at,tried_at", { count: "exact" }).order("id")),
      every(() => db.from("sold_builds").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id"))
    ]);
    const state = new Map(looks.map((r) => [Number(r.id), r])), day = new Date().toISOString().slice(0, 10);
    const list = rankCards(cards.map((c) => ({ ...c, id: Number(c.id) })));
    return {
      builds: builds.map((b) => ({ ...b, ...progressOf(b, list, state) })),
      sets: setsOf(cards),
      today: { used: looks.filter((r) => [r.looked_at, r.tried_at].some((t) => t && new Date(t).toISOString().startsWith(day))).length, of: DAILY_LIMIT },
      kept: looks.filter((r) => r.pence != null).length
    };
  } catch (err) {
    if (!missing(err)) console.error("builds:", err?.message);
    return { error: missing(err) ? PENDING : "Builds can't be read just now. Try again in a moment." };
  }
}

export async function addBuild(raw) {
  try {
    const db = createServiceClient(), build = cleanBuild(raw, setsOf(await cardsIn(db)));
    if (!build) return { ok: false, error: "Choose an era or a set first." };
    const { error } = await db.from("sold_builds").insert(build);
    return error ? { ok: false, error: say(error) } : { ok: true };
  } catch (err) { return { ok: false, error: say(err) }; }
}
export async function pauseBuild(id, paused) {
  const { error } = await createServiceClient().from("sold_builds").update({ paused: !!paused }).eq("id", id);
  return error ? { ok: false, error: say(error) } : { ok: true };
}
/** The prices it found stay: other builds and the site use them. */
export async function deleteBuild(id) {
  const { error } = await createServiceClient().from("sold_builds").delete().eq("id", id);
  return error ? { ok: false, error: say(error) } : { ok: true };
}

/** Items with the eBay price we already hold, where it is fresh enough to post. A failed read just means looking it up. */
export async function withEbay(rows) {
  const ids = rows.filter((x) => x.kind === "card" && x.lang === "en").map((x) => x.id), got = new Map();
  if (ids.length) {
    try {
      const { data, error } = await createServiceClient().from("sold_cards").select("id,uk_pence,uk_used,psa10_pence,psa10_used,looked_at").in("id", ids).gte("looked_at", new Date(Date.now() - FRESH_DAYS * 86400000).toISOString());
      if (error) { if (!missing(error)) console.error("kept prices:", error.message); } else for (const r of data) got.set(Number(r.id), r);
    } catch (err) { console.error("kept prices:", err?.message); }
  }
  // Named even when there is none, so an old one in a draft is cleared.
  return rows.map((x) => { const r = got.get(x.id); return { ...x, ebay: r ? { looked: rawOnly(r.looked_at) ? "sold" : "both", at: String(r.looked_at).slice(0, 10), sold: r.uk_pence, sales: r.uk_used || null, ...(rawOnly(r.looked_at) ? { psa10: null, salesPsa10: null } : { psa10: r.psa10_pence, salesPsa10: r.psa10_used || null }) } : null }; });
}
