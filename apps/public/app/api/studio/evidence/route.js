import { NextResponse } from "next/server";
import { studioRefusal } from "@/lib/studio/gate";
import { MAX_ITEMS } from "@/lib/studio/post";
import { evidenceFor } from "@/lib/studio/evidence";
import { loadCachedSold } from "@/lib/card-page";
import { loadItemsById } from "@/lib/market/items";
import { parseIds } from "@/lib/market/read";
import { searchOf, versionOf } from "@/lib/studio/versions";

/** The sales behind each card's eBay price, off the answer already kept. Never looks anything up. */
export async function GET(request) {
  const no = await studioRefusal();
  if (no) return no;
  const p = request.nextUrl.searchParams, basis = p.get("basis") === "psa10" ? "psa10" : "sold";
  const items = await loadItemsById(parseIds(p.get("ids"), MAX_ITEMS));
  if (!items) return NextResponse.json({ ok: false, error: "The card list can't be read just now. Try again in a moment." }, { status: 503 });
  // Which copy of each card: v=274145:prerelease,... Anything unknown is the ordinary one.
  const copies = new Map((p.get("v") || "").split(",").map((s) => s.split(":")));
  const sales = await Promise.all(items.map(async (row) => {
    const x = { ...row, version: versionOf({ version: copies.get(String(row.id)) }) };
    const kept = x.q ? await loadCachedSold({ name: searchOf(x) }, { maxAgeDays: 3650 }) : null;
    return [x.id, kept ? { ...evidenceFor(x, kept.comps, basis), at: String(kept.fetchedAt).slice(0, 10) } : null];
  }));
  return NextResponse.json({ ok: true, sales: Object.fromEntries(sales) });
}
