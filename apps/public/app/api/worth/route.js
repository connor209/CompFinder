import { NextResponse } from "next/server";
import { loadWeekly, parseIds } from "@/lib/market/read";

/** Reads our own database only. A list of card ids in, never who asked or what they own. */
export async function GET(request) {
  const ids = parseIds(request.nextUrl.searchParams.get("ids")).sort((a, b) => a - b);
  if (!ids.length) return NextResponse.json({ ok: false, error: "No cards asked for." }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, weekly: await loadWeekly(ids) }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=3600" } });
  } catch (err) {
    console.error("api/worth:", err?.message);
    return NextResponse.json({ ok: false, error: "Couldn't read the prices just now." }, { status: 503 });
  }
}
