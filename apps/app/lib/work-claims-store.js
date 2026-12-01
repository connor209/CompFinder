/**
 * Where work claims are kept (migration 051). `work_claims` is named in THIS
 * FILE ONLY, and every call degrades: before 051 nothing is read or written,
 * and CardCropper carries on without claims. What a claim means is
 * work-claims.js.
 */
import { claimRow } from "./work-claims.js";

const TABLE = "work_claims";
const COLUMNS = "job_key,job_name,stage,state,who,computer,done_count,total_count,started_at,updated_at,finished_at";

export function isMissingTable(err) {
  const msg = String(err?.message || err || "");
  return err?.code === "42P01" || err?.code === "PGRST205" || /work_claims|does not exist|schema cache/i.test(msg);
}
const fail = (error) => (isMissingTable(error) ? { ok: false, missing: true } : { ok: false, error: error?.message || String(error) });

/** Claims on these jobs (every claim touched in the last 60 days when `jobKeys` is empty). */
export async function listClaims(sb, userId, jobKeys = []) {
  try {
    let q = sb.from(TABLE).select(COLUMNS).eq("user_id", userId);
    const keys = (jobKeys || []).map(String).filter(Boolean).slice(0, 500);
    if (keys.length) q = q.in("job_key", keys);
    else q = q.gte("updated_at", new Date(Date.now() - 60 * 86400000).toISOString());
    const { data, error } = await q.order("updated_at", { ascending: false }).limit(1000);
    if (error) return fail(error);
    return { ok: true, claims: data || [] };
  } catch (e) { return fail(e); }
}

/** Claim, touch, finish or release one job at one stage. Returns the claim as it was before. */
export async function saveClaim(sb, userId, claim, at = new Date()) {
  try {
    const { data: prevRows, error: readError } = await sb.from(TABLE).select(COLUMNS)
      .eq("user_id", userId).eq("job_key", String(claim.job_key)).eq("stage", claim.stage).limit(1);
    if (readError) return fail(readError);
    const prev = prevRows?.[0] || null;
    const row = claimRow(claim, { userId, prev, at });
    const { error } = await sb.from(TABLE).upsert(row, { onConflict: "user_id,job_key,stage" });
    if (error) return fail(error);
    return { ok: true, before: prev, claim: row };
  } catch (e) { return fail(e); }
}
