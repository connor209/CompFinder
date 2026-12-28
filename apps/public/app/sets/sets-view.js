import { unstable_cache } from "next/cache";
import { hubView, setsFromManifest } from "@/lib/card-page";
import { loadSetIndex } from "@/lib/set-board-store";
import { withUpcoming } from "@/lib/upcoming";
import { cachedAllSets } from "./cached-sets";

const index = unstable_cache(async () => { const v = await loadSetIndex(); if (!v) throw new Error("no set list yet"); return v; }, ["set-index"], { revalidate: 3600, tags: ["soldcomps-cache"] });

/**
 * The sets, for /sets and its picture. The morning job's list where there is
 * one, and what /sets always read where there isn't. Never throws: the front
 * page links here, and hubView has a list that needs no database.
 * `soon` is the sets with a page of facts instead: not out, or only just.
 */
export async function setsView() {
  const v = await everySet();
  return { ...v, ...withUpcoming(v.sets) };
}

async function everySet() {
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
