/** What SoldComps says is left this month. Asking is free. Server only. */
import { readUsage } from "./budget.js";

const KEEP_MS = 5 * 60000;
let kept = null;

/** null when it can't be read: a price must never wait on this, or fail because of it. */
export async function soldCompsUsage(apiKey, now = Date.now()) {
  if (kept && now - kept.at < KEEP_MS) return kept.usage;
  let usage = null;
  try {
    const res = await fetch("https://api.sold-comps.com/usage", { headers: { Authorization: `Bearer ${apiKey}` }, cache: "no-store", signal: AbortSignal.timeout(1500) });
    if (res.ok) usage = readUsage(await res.json());
    if (!usage) console.error("SoldComps usage couldn't be read: HTTP", res.status);
  } catch (err) { console.error("SoldComps usage couldn't be read:", err?.message); }
  kept = { usage, at: now };
  return usage;
}
