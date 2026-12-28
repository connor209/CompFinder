/** What is left of the month's lookups, and how many visitors have used. For our own jobs only. */
import { NextResponse } from "next/server";
import { VISITORS, dayStart, visitorMode } from "@/lib/budget";
import { soldCompsUsage } from "@/lib/soldcomps-usage";
import { createServiceClient } from "@/lib/supabase";
import { isTrustedCaller } from "@/lib/trusted";

export const dynamic = "force-dynamic";

export async function GET(request) {
  if (!isTrustedCaller(request)) return NextResponse.json({ ok: false }, { status: 401 });
  const usage = process.env.SOLDCOMPS_API_KEY ? await soldCompsUsage(process.env.SOLDCOMPS_API_KEY) : null;
  const today = dayStart(), yesterday = dayStart(Date.now() - 86400000);
  let visitors = null;
  try {
    const { data, error } = await createServiceClient().from("public_rate_limit").select("window_start,count").eq("ip", VISITORS).gte("window_start", yesterday);
    if (error) throw error;
    const on = (day) => data.find((r) => Date.parse(r.window_start) === Date.parse(day))?.count ?? 0;
    visitors = { today: on(today), yesterday: on(yesterday) };
  } catch (err) { console.error("visitor lookups couldn't be read:", err?.message); }
  return NextResponse.json({ ok: true, usage, visitors, mode: visitors && visitorMode(usage, visitors.today) });
}
