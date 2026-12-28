/** What is left of the month's lookups, asked of the site, which holds the key. null when it can't say. */
import { auditHeaders } from "./audit-headers.mjs";

export async function lookups(base) {
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/api/usage`, { headers: auditHeaders(), signal: AbortSignal.timeout(20000) });
    const json = await res.json().catch(() => null);
    if (!json?.ok) throw new Error(`HTTP ${res.status}`);
    return json;
  } catch (err) { console.log(`What's left of the month's lookups couldn't be read (${err.message}), so nothing is held back this time.`); return null; }
}
