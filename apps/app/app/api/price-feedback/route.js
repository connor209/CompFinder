import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordFeedback } from "@/lib/feedback-store";
import { REASONS, feedbackProblem } from "@/lib/price-feedback";
import { cropperVoteArgs } from "@/lib/cardcropper-api";

/**
 * 👍 / 👎 on a price from CardCropper's batch pricing page, into the same
 * feedback store the app's own screens write (lib/feedback-store.js) (surface "cardcropper").
 * A vote never moves a price; export-feedback.mjs reads them.
 *
 * GET  → { ok, reasons }
 * POST { verdict: up | down | clear, reason? (a down needs one), comment?, key?, row }
 */
export async function GET() {
  return NextResponse.json({ ok: true, reasons: REASONS });
}

export async function POST(request) {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "Not signed in.", isAuthError: true }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Request body wasn't valid JSON." }, { status: 400 });
  }
  const problem = feedbackProblem({ verdict: body?.verdict, reason: body?.verdict === "down" ? body?.reason : null, surface: "cardcropper" });
  if (problem) return NextResponse.json({ ok: false, error: problem }, { status: 400 });
  const r = await recordFeedback(sb, cropperVoteArgs({ verdict: body.verdict, reason: body.reason, comment: body.comment, row: body.row || {}, key: body.key }));
  return NextResponse.json(r, { status: r.ok || r.missing ? 200 : 500 });
}
