import { unstable_cache } from "next/cache";
import { hubView, setsFromManifest } from "@/lib/card-page";
import { loadSetIndex } from "@/lib/set-board-store";
import { loadFacets } from "@/lib/market/items";
import { withUpcoming } from "@/lib/upcoming";
import { cachedAllSets } from "./cached-sets";

const index = unstable_cache(async () => { const v = await loadSetIndex(); if (!v) throw new Error("no set list yet"); return v; }, ["set-index"], { revalidate: 3600, tags: ["soldcomps-cache"] });

const facets = unstable_cache(async () => {
  const f = await loadFacets();
  if (!f?.sets?.length) throw new Error("no menus yet");
  return f.sets.filter((s) => s.kind === "card" && s.lang === "en").map(({ slug, name, released }) => ({ slug, name, released: released || null }))
    .sort((a, b) => String(b.released || "").localeCompare(String(a.released || "")) || a.name.localeCompare(b.name, "en"));
}, ["set-rest-1"], { revalidate: 3600, tags: ["soldcomps-cache"] });

/**
 * The sets, for /sets and its picture. The morning job's list where there is
 * one, and what /sets always read where there isn't. Never throws: the front
 * page links here, and hubView has a list that needs no database.
 * `soon` is the sets with a page of facts instead: not out, or only just.
 */
export async function setsView() {
  const [v, others] = await Promise.all([rankedSets(), facets().catch((err) => { console.error("/sets, the rest:", err?.message); return []; })]);
  const seen = withUpcoming(v.sets), has = new Set([...v.sets, ...(seen.soon || [])].map((s) => s.slug));
  // Every other English set we hold cards for. Each has a page listing them.
  // A set off the hand-made list has no release date, and its era is read from one.
  const dates = new Map(others.map((s) => [s.slug, s.released]));
  seen.sets = (seen.sets || v.sets).map((s) => (s.released ? s : { ...s, released: dates.get(s.slug) || null }));
  return { ...v, ...seen, rest: others.filter((s) => !has.has(s.slug)) };
}

async function rankedSets() {
  let list = null;
  try { list = await index(); } catch (err) { console.error("/sets:", err?.message); }
  if (list) {
    const has = new Set(list.sets.map((s) => s.slug));
    // A set with a page but no ranking yet is still listed, or nothing links to it.
    return { ranked: true, complete: true, priced: true, sets: [...list.sets, ...setsFromManifest().filter((s) => !has.has(s.slug))] };
  }
  let result = null;
  try { result = await cachedAllSets(); } catch (err) {
    // Logged: a silent fallback looks exactly like a warmer that has not run.
    console.error("/sets: could not price the sets, falling back to the manifest", err);
  }
  return { ranked: false, ...hubView(result) };
}
