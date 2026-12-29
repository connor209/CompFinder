import { NextResponse } from "next/server";
import { parseIds } from "@/lib/market/read";
import { loadCardVersions } from "@/lib/printings-store";

/** What each version of one card sells for. Our own database only: this can't spend a lookup. */
export async function GET(request) {
  const [id] = parseIds(request.nextUrl.searchParams.get("id"), 1);
  if (!id) return NextResponse.json({ ok: false, error: "No card asked for." }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, card: await loadCardVersions(id) }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" } });
  } catch (err) {
    console.error("api/versions:", err?.message);
    return NextResponse.json({ ok: false, error: "Couldn't read the prices just now." }, { status: 503 });
  }
}
