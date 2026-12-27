import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hear, linkBy, makeBot } from "@/lib/messages-run.js";
import { ebayFor } from "@/lib/messages-ctx.js";

/**
 * Where the messages bot's replies and buttons land. Telegram proves it is
 * Telegram with the secret we gave it for this account's bot; without one the
 * call is refused. hear() then only listens to the one chat that was connected.
 */
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(request) {
  const secret = request.headers.get("x-telegram-bot-api-secret-token") || "";
  if (!/^[0-9a-f]{48}$/.test(secret)) return NextResponse.json({ ok: false }, { status: 401 });
  const admin = createAdminClient();
  let link;
  try { link = await linkBy(admin, "hook_secret", secret); }
  catch { return NextResponse.json({ ok: false }, { status: 503 }); } // Telegram tries again
  if (!link) return NextResponse.json({ ok: false }, { status: 401 });
  const bot = makeBot(link.bot_token), update = await request.json().catch(() => null);
  try { await hear({ db: admin, bot, ebay: async () => (await ebayFor(admin, link.user_id)).api }, link, update); }
  catch (e) {
    console.error("[messages] telegram", e?.message || e);
    // Not retried: a retry could come after a send we lost track of.
    const chat = update?.message?.chat?.id ?? update?.callback_query?.message?.chat?.id;
    if (link.chat_id && Number(chat) === Number(link.chat_id)) await bot("sendMessage", { chat_id: link.chat_id, text: "Something went wrong with that. Look on eBay to see whether your reply went before trying again." }).catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
