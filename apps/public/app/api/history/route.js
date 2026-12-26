import { NextResponse } from "next/server";
import { loadHistory, parseIds } from "@/lib/market/read";

/** One card's guide price over time. Our own database only. */
export async function GET(request) {
  const [id] = parseIds(request.nextUrl.searchParams.get("id"), 1);
  if (!id) return NextResponse.json({ ok: false, error: "No card asked for." }, { status: 400 });
  try {
    const guide = await loadHistory(id);
    return NextResponse.json({ ok: true, guide }, { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" } });
  } catch (err) {
    console.error("api/history:", err?.message);
    return NextResponse.json({ ok: false, error: "Couldn't read the prices just now." }, { status: 503 });
  }
}
