import { NextResponse } from "next/server";
import { cronRefusal } from "@/lib/cron-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncPrices, prunePriceHistory } from "@/lib/pricesync";
import { refreshEurGbp } from "@/lib/fx";

/**
 * Nightly Cardmarket price pull (Vercel Cron — see vercel.json), then thin the
 * old history. Same work as the "Sync now" button in Settings; this is the
 * unattended path, so it's guarded by CRON_SECRET rather than a session.
 *
 * GET /api/cron/prices           every enabled game not already done tonight
 * GET /api/cron/prices?game=x    just one
 *
 * Runs three times a night (04, 05 and 06 UTC), because every game no longer
 * fits in one five-minute run. Each picks up what the last one had no time for.
 *
 * Also refreshes the ECB's euro→pound rate (lib/fx.js, migration 043).
 */
export const maxDuration = 300;

export async function GET(request) {
  const refused = cronRefusal(request);
  if (refused) return NextResponse.json({ ok: false, error: refused.error }, { status: refused.status });

  let admin;
  try {
    admin = createAdminClient();
  } catch (e) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }

  const game = new URL(request.url).searchParams.get("game");
  // The euro rate every Cardmarket figure is shown at. A failure here is
  // reported and changes nothing: yesterday's rate stays in place. First,
  // because a run that is stopped for taking too long never reaches the end.
  const fx = await refreshEurGbp(admin);
  let results;
  try {
    results = await syncPrices(admin, { game, skipFresh: !game });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }

  const waiting = results.filter((r) => r.waiting).length;
  const failed = results.filter((r) => !r.ok && !r.waiting).length;
  // Only when there was time for everything, or it would cut the run short itself.
  const pruned = game || waiting ? null : await prunePriceHistory(admin);
  return NextResponse.json({ ok: failed === 0, games: results.length - waiting, waiting, failed, pruned, fx, results });
}
