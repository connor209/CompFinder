import { NextResponse } from "next/server";
import { studioRefusal } from "@/lib/studio/gate";
import { MAX_ITEMS } from "@/lib/studio/post";
import { evidenceFor } from "@/lib/studio/evidence";
import { loadCachedSold } from "@/lib/card-page";
import { loadItemsById } from "@/lib/market/items";
import { parseIds } from "@/lib/market/read";

/** The sales behind each card's eBay price, off the answer already kept. Never looks anything up. */
export async function GET(request) {
  const no = await studioRefusal();
  if (no) return no;
  const p = request.nextUrl.searchParams, basis = p.get("basis") === "psa10" ? "psa10" : "sold";
  const items = await loadItemsById(parseIds(p.get("ids"), MAX_ITEMS));
  if (!items) return NextResponse.json({ ok: false, error: "The card list can't be read just now. Try again in a moment." }, { status: 503 });
  const sales = await Promise.all(items.map(async (x) => {
    const kept = x.q ? await loadCachedSold({ name: x.q }, { maxAgeDays: 3650 }) : null;
    return [x.id, kept ? { ...evidenceFor(x, kept.comps, basis), at: String(kept.fetchedAt).slice(0, 10) } : null];
  }));
  return NextResponse.json({ ok: true, sales: Object.fromEntries(sales) });
}
