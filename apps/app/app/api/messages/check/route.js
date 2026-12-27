import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAndNote, linkBy, makeBot } from "@/lib/messages-run.js";
import { checkCtx } from "@/lib/messages-ctx.js";

/**
 * Look for new eBay messages and pass them to Telegram. The database's timer
 * asks every 3 minutes (migration 062), with the key made for that account when
 * it was set up. The answer is counts: it is kept in the database for a while.
 */
export const maxDuration = 120;
export const dynamic = "force-dynamic";

export async function POST(request) {
  const key = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!/^[0-9a-f]{48}$/.test(key)) return NextResponse.json({ ok: false }, { status: 401 });
  try {
    const admin = createAdminClient(), link = await linkBy(admin, "check_key", key);
    if (!link) return NextResponse.json({ ok: false }, { status: 401 });
    if (!link.chat_id) return NextResponse.json({ ok: true, passed: 0 });
    const ctx = await checkCtx(admin, link).catch((e) => ({ db: admin, bot: makeBot(link.bot_token), me: "-", ebay: { recent: async () => { throw e; } } }));
    const r = await checkAndNote(ctx, link);
    if (!r.ok) console.error("[messages]", r.error);
    return NextResponse.json({ ok: r.ok, passed: r.passed ?? 0 });
  } catch (e) {
    console.error("[messages]", e?.message || e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
