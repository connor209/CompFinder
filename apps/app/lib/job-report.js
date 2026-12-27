/**
 * What a nightly job did, for the morning message in Telegram
 * (scripts/morning.mjs, migration 061), and the one-off key that message uses
 * to ask how many orders are waiting.
 *
 * `job_reports` is only named here on the app's side. A report that can't be
 * saved never fails the job: the message then says the job didn't report.
 */
import { createHash, timingSafeEqual } from "node:crypto";

export const KEY_MINUTES = 10;
export const londonDay = (now = Date.now()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Where this app is served, so the message knows where to ask. Vercel sets the name. */
export function appUrl(env = process.env) {
  const host = env.VERCEL_ENV === "production" ? env.VERCEL_PROJECT_PRODUCTION_URL : null;
  return host ? `https://${host}` : null;
}

export async function reportJob(admin, job, { ok, note = null, detail = {} }) {
  try {
    const { error } = await admin.from("job_reports")
      .upsert({ job, day: londonDay(), ok: !!ok, note, detail, at: new Date().toISOString() }, { onConflict: "job,day" });
    if (error) console.warn(`[job-report] ${job}: ${error.message}`);
  } catch (e) {
    console.warn(`[job-report] ${job}: ${e?.message || e}`);
  }
}

/** Is `key` the one saved in this row, and saved just now? Only our own server key can save one. */
export function keyFits(row, key, now = Date.now()) {
  const want = row?.detail?.hash;
  if (!key || typeof want !== "string") return false;
  const age = now - Date.parse(row.at);
  if (!(age > -60000 && age < KEY_MINUTES * 60000)) return false;
  const a = Buffer.from(createHash("sha256").update(String(key)).digest("hex")), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Used once: whoever deletes the row is the one it lets in. */
export async function useKey(admin, key) {
  const { data } = await admin.from("job_reports").select("at,detail").eq("job", "orders-key").order("day", { ascending: false }).limit(1);
  const row = data?.[0];
  if (!keyFits(row, key)) return null;
  const { data: gone, error } = await admin.from("job_reports").delete().eq("job", "orders-key").eq("at", row.at).select("job");
  return !error && gone?.length ? row.detail.user : null;
}

/** Counts only. No name, address or card leaves the app for this. */
export function countWaiting(lines) {
  const orders = new Set(), labelled = new Set();
  let cards = 0;
  for (const l of lines || []) {
    orders.add(l.orderId);
    if (l.labelPrinted) labelled.add(l.orderId);
    cards += Math.max(1, Number(l.quantity) || 1);
  }
  return { orders: orders.size, cards, labelled: labelled.size };
}
