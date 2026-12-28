/**
 * Tells Telegram, once a day, when visitors are using lookups fast enough that the
 * site has started falling back on prices it holds. Run beside the ten-minute
 * posting job, so it says so within minutes. Never fails that job.
 */
import { makeTelegram } from "../tools/social/telegram.mjs";
import { londonDay } from "../tools/social/pick.mjs";
import { lookupsWarning } from "./lib/morning.mjs";
import { makeRest } from "./lib/rest.mjs";
import { lookups } from "./lib/usage.mjs";

const E = process.env;
try {
  const tg = makeTelegram(E.TELEGRAM_BOT_TOKEN, E.TELEGRAM_CHAT_ID), text = lookupsWarning(await lookups(E.PUBLIC_SITE_URL || "https://comp-finder-public.vercel.app"));
  if (text && tg?.ready) {
    const { call, remove } = makeRest(E.NEXT_PUBLIC_SUPABASE_URL, E.SUPABASE_SERVICE_ROLE_KEY), day = londonDay(Date.now()), job = text.job;
    // The row can only be saved once, so the message only goes once.
    await call("job_reports", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ job, day, ok: false, note: text.say }) });
    try { await tg.say(text.say); } catch (err) { await remove("job_reports", `job=eq.${job}&day=eq.${day}`).catch(() => {}); throw err; }
  }
} catch (err) { if (err.status !== 409) console.log(`::warning::Lookups weren't checked: ${err.message}`); }
