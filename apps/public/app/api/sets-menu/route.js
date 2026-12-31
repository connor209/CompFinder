import { NextResponse } from "next/server";
import { byEra } from "@/lib/eras";
import { setsView } from "../../sets/sets-view";

export const dynamic = "force-dynamic";

/** Every set by era, for the menu under "Sets". Read off the list /sets has already saved, and never a price lookup. */
export async function GET() {
  const { sets, soon, rest } = await setsView();
  const list = [...soon, ...sets, ...rest].map(({ slug, name, released }) => ({ slug, name, released: released || null })).sort((a, b) => String(b.released || "").localeCompare(String(a.released || "")) || a.name.localeCompare(b.name, "en"));
  const eras = byEra(list).map((e) => ({ key: e.key, sets: e.sets.map(({ slug, name }) => ({ slug, name })) }));
  return NextResponse.json({ ok: true, eras }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" } });
}
