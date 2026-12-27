import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchPendingOrders, getValidUserAccessToken } from "@/lib/ebay";
import { LABELLED_WINDOW_DAYS, loadPackedOrderIds, sheetLines } from "@/lib/packed-store.js";
import { countWaiting, useKey } from "@/lib/job-report.js";

/**
 * How many orders are waiting to be packed, for the morning message. Asked with
 * a key the message saved a moment ago with our own server key, good once and
 * for ten minutes (lib/job-report.js), so nobody else can ask and there is no
 * secret to set up. The same orders the pull sheet shows, as three numbers.
 */
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(request) {
  const key = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!/^[0-9a-f]{64}$/.test(key)) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  try {
    const admin = createAdminClient();
    const userId = await useKey(admin, key);
    if (!userId) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
    const token = await getValidUserAccessToken(admin, userId);
    if (!token) return NextResponse.json({ ok: false, error: "eBay isn't connected." });
    const { lines, labelledError } = await fetchPendingOrders(token, { labelledWithinDays: LABELLED_WINDOW_DAYS });
    const packed = await loadPackedOrderIds(admin, lines.filter((l) => l.labelPrinted).map((l) => l.orderId));
    return NextResponse.json({ ok: true, ...countWaiting(sheetLines(lines, packed.ok ? packed.ids : null)), partial: !!labelledError || !packed.ok });
  } catch (e) {
    console.error("[orders-waiting]", e?.message || e);
    return NextResponse.json({ ok: false, error: "eBay didn't answer." }, { status: 502 });
  }
}
