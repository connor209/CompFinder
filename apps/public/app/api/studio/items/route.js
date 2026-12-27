import { NextResponse } from "next/server";
import { studioRefusal } from "@/lib/studio/gate";
import { MAX_ITEMS } from "@/lib/studio/post";
import { loadItems, loadItemsById } from "@/lib/market/items";
import { loadSwings } from "@/lib/studio/swings";
import { parseIds } from "@/lib/market/read";
import { withEbay } from "@/lib/studio/builds-store";

/** Cards and sealed for the Studio's lists: a search, a filter, or a list of ids. */
export async function GET(request) {
  const no = await studioRefusal();
  if (no) return no;
  const p = Object.fromEntries(request.nextUrl.searchParams);
  if (p.swings) return NextResponse.json({ ok: true, swings: Object.fromEntries(await loadSwings(parseIds(p.swings, MAX_ITEMS))) });
  if (p.ids) {
    const rows = await loadItemsById(parseIds(p.ids, MAX_ITEMS));
    return rows ? NextResponse.json({ ok: true, rows: await withEbay(rows), total: rows.length }) : notReady();
  }
  const pounds = (v) => { const n = Number(v); return n > 0 ? Math.round(n * 100) : null; };
  const res = await loadItems({
    kind: p.kind, lang: p.lang, set: p.set, lane: p.lane, artist: p.artist, cardType: p.cardType, sealedType: p.sealedType, rarity: p.rarity,
    name: (p.name || "").slice(0, 60), q: (p.q || "").slice(0, 60), min: pounds(p.min), max: pounds(p.max), withPicture: p.withPicture === "1",
    sort: p.sort, size: Math.min(MAX_ITEMS, Math.max(1, parseInt(p.size, 10) || 24))
  });
  return res ? NextResponse.json({ ok: true, ...res, rows: await withEbay(res.rows) }) : notReady();
}
const notReady = () => NextResponse.json({ ok: false, error: "The card list isn't ready. It is filled each morning, once migration 053 has been run." }, { status: 503 });
