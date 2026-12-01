import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { listRules, saveRule } from "@/lib/price-rules-store";
import { RULE_KINDS, describeRule, isEmptyRule, normaliseRule, ruleComment, ruleKeyFor } from "@/lib/price-rules";
import { recordFeedback } from "@/lib/feedback-store";
import { cropperRuleArgs } from "@/lib/cardcropper-api";

/**
 * Your rules for a card ("these sales aren't this card"), for callers outside
 * the app's own screens — CardCropper's batch pricing page. The same store
 * Add copies writes (lib/price-rules-store.js), so a rule saved in either
 * applies wherever the house route prices the card.
 *
 * GET  → { ok, kinds, rules: [{ card_key, label, kinds, words, note, updated_at }] }
 * POST { key | card, label, rule: { kinds, words, note }, row? }
 *      → saves (an empty rule removes it). `key` is the rule_key a
 *        /api/batch-comps answer carries; `card` ({ name, number, set,
 *        variant, language }) is read with ruleKeyFor() when no key is sent.
 *        With `row` (the CardCropper row, as /api/price-feedback takes it) the
 *        rule is also told to feedback as a 👎 "wrong card", as Add copies does.
 */
async function signedIn() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  return user ? { sb, user } : null;
}

export async function GET() {
  const s = await signedIn();
  if (!s) return NextResponse.json({ ok: false, error: "Not signed in.", isAuthError: true }, { status: 401 });
  const r = await listRules(s.sb, s.user.id);
  const kinds = RULE_KINDS.map((k) => ({ key: k.key, label: k.label, hint: k.hint }));
  if (!r.ok) return NextResponse.json({ ok: false, kinds, rules: [], missing: !!r.missing, error: r.error || "Rules are not set up yet (migration 050)." });
  return NextResponse.json({ ok: true, kinds, rules: r.rows });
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
  const key = typeof body?.key === "string" && body.key.startsWith("v1|") ? body.key : body?.card ? ruleKeyFor(body.card) : null;
  if (!key) return NextResponse.json({ ok: false, error: "Send the card's rule_key (from /api/batch-comps) or the card." }, { status: 400 });
  const rule = normaliseRule(body.rule || {});
  const saved = await saveRule(s.sb, s.user.id, { key, label: body.label, rule });
  if (!saved.ok) return NextResponse.json({ ...saved, key }, { status: saved.missing ? 200 : 500 });
  let feedback = null;
  if (body.row && !isEmptyRule(rule)) {
    feedback = await recordFeedback(s.sb, cropperRuleArgs(body.row, rule, ruleComment(rule), key));
  }
  return NextResponse.json({ ok: true, key, rule: saved.rule || null, removed: !!saved.removed, described: isEmptyRule(rule) ? "" : describeRule(rule), feedback: feedback ? { ok: feedback.ok, missing: !!feedback.missing } : null });
}
