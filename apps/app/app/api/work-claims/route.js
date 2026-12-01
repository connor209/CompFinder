import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { listClaims, saveClaim } from "@/lib/work-claims-store";
import { STALE_MS, claimProblem } from "@/lib/work-claims";

/**
 * Who is working on which CardUploader job, for CardCropper on more than one
 * computer under one account (lib/work-claims.js, migration 051).
 *
 * GET  ?jobs=<key>,<key>  → { ok, claims, stale_ms }   (no jobs: the last 60 days)
 * POST { job_key, job_name, stage: grading|pricing, state: working|done|released,
 *        who, computer, done, total } → { ok, before, claim }
 *
 * Before 051 both answer { ok: false, missing: true } and CardCropper carries
 * on without claims.
 */
async function signedIn() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  return user ? { sb, user } : null;
}

export async function GET(request) {
  const s = await signedIn();
  if (!s) return NextResponse.json({ ok: false, error: "Not signed in.", isAuthError: true }, { status: 401 });
  const jobs = String(new URL(request.url).searchParams.get("jobs") || "").split(",").map((x) => x.trim()).filter(Boolean);
  const r = await listClaims(s.sb, s.user.id, jobs);
  return NextResponse.json({ ...r, stale_ms: STALE_MS }, { status: r.ok || r.missing ? 200 : 500 });
}

export async function POST(request) {
  const s = await signedIn();
  if (!s) return NextResponse.json({ ok: false, error: "Not signed in.", isAuthError: true }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Request body wasn't valid JSON." }, { status: 400 });
  }
  const problem = claimProblem(body || {});
  if (problem) return NextResponse.json({ ok: false, error: problem }, { status: 400 });
  const r = await saveClaim(s.sb, s.user.id, body);
  return NextResponse.json(r, { status: r.ok || r.missing ? 200 : 500 });
}
