import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkAndNote, connectBot, isMissing, linkBy, pairLinks, saveQuick, turnOff } from "@/lib/messages-run.js";
import { checkCtx } from "@/lib/messages-ctx.js";

/** The "eBay messages in Telegram" card in Settings. Never hands back the token or a key. */
export const maxDuration = 120;
export const dynamic = "force-dynamic";

async function whoIs() {
  const { data: { user } } = await (await createClient()).auth.getUser();
  return user;
}
async function status(admin, userId) {
  const link = await linkBy(admin, "user_id", userId);
  const { data: acct, error } = await admin.from("ebay_accounts").select("message_scope").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return {
    ok: true, connected: !!acct, allowed: acct?.message_scope === true, bot: link?.bot_name || null,
    paired: !!link?.chat_id, group: Number(link?.chat_id) < 0, checkedAt: link?.checked_at || null, error: link?.last_error || null, quick: link?.quick || []
  };
}
const fail = (e) => (isMissing(e) || /message_scope/.test(e?.message || "")
  ? NextResponse.json({ ok: false, missing: true, error: "Run migration 062 in Supabase first (supabase/migrations/062_ebay_messages.sql)." })
  : NextResponse.json({ ok: false, error: e?.message || "That didn't work." }));

export async function GET() {
  const user = await whoIs();
  if (!user) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  try { return NextResponse.json(await status(createAdminClient(), user.id)); } catch (e) { return fail(e); }
}

export async function POST(request) {
  const user = await whoIs();
  if (!user) return NextResponse.json({ ok: false, error: "Not signed in." }, { status: 401 });
  const body = await request.json().catch(() => ({})), admin = createAdminClient();
  try {
    if (body.action === "bot") {
      await connectBot(admin, user.id, String(body.token || "").trim(), `https://${request.headers.get("host")}`);
    } else if (body.action === "off") await turnOff(admin, user.id);
    else {
      const link = await linkBy(admin, "user_id", user.id);
      if (!link) throw new Error("Connect a bot first.");
      if (body.action === "pair") return NextResponse.json({ ok: true, links: await pairLinks(admin, link) });
      if (body.action === "quick") await saveQuick(admin, link, body.quick);
      else if (body.action === "check") {
        if (!link.chat_id) throw new Error("Connect a chat first.");
        const r = await checkAndNote(await checkCtx(admin, link), link);
        return NextResponse.json({ ...(await status(admin, user.id)), ok: r.ok, error: r.error || null, passed: r.passed });
      } else throw new Error("I don't know that one.");
    }
    return NextResponse.json(await status(admin, user.id));
  } catch (e) { return fail(e); }
}
