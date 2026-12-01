/**
 * What CardCropper asks the app for, beyond /api/batch-comps' two pricing
 * forms. CardCropper (connor209/CardCropper) is the desktop tool batches are
 * priced in now that CardUploader holds the inventory; the app is its pricing
 * engine. Everything here reuses the lab's own definitions so the two screens
 * cannot price, rule or vote differently:
 *
 * - `repriceItems` — the house price over sales a person picked, exactly as
 *   Add copies' "Use this price" works it out (lab-evidence.js evidencePrice
 *   → house-pricing.js housePrice). No SoldComps call.
 * - `cropperLabRow` — a CardCropper batch row put into the shape the lab's
 *   `ruleFeedbackArgs()` already reads, so a rule saved from CardCropper is
 *   told to feedback exactly as one saved in Add copies is.
 * - `cropperVoteArgs` — a 👍 / 👎 from CardCropper, as recordFeedback() takes it.
 *
 * Pure and framework-free; scripts/check-cardcropper-api.mjs runs it.
 */
import { evidencePrice } from "./lab-evidence.js";
import { ruleFeedbackArgs } from "./lab-draft.js";

/** Most items one reprice call takes. */
export const REPRICE_MAX = 200;

const pounds = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * `items`: [{ id, sales: [{ price, postage }], condition, game }] — pounds, as
 * the sales came back from /api/batch-comps. Each answer: { id, n, method,
 * basis_pence, suggested_pence, suggested_price, floor_pence }.
 */
export function repriceItems(items) {
  return (items || []).slice(0, REPRICE_MAX).map((it, i) => {
    const evidence = (Array.isArray(it?.sales) ? it.sales : []).map((s, j) => ({
      id: String(j), price: pounds(s?.price) ?? 0, postage: pounds(s?.postage) ?? 0, counted: true
    }));
    const p = evidencePrice(evidence, null, { condition: it?.condition || "NM", game: it?.game || "" });
    return {
      id: it?.id ?? i,
      n: p.n,
      method: p.method,
      basis_pence: p.basisPence,
      suggested_pence: p.suggestedPence,
      suggested_price: p.suggestedPence == null ? null : p.suggestedPence / 100,
      floor_pence: p.floorPence
    };
  });
}

/**
 * A CardCropper row → the lab row ruleFeedbackArgs() reads. CardCropper sends
 * { sku, title, number, set, rule_key, price (pounds, what it will list at),
 * comps: { price (pounds), confidence, decision, evidence: [{ title, price,
 * postage, total, counted, reason_code }] } }.
 */
export function cropperLabRow(row = {}) {
  const c = row.comps || {};
  const toPence = (v) => (pounds(v) == null ? null : Math.round(pounds(v) * 100));
  return {
    title: String(row.title || ""),
    cardNumber: String(row.number || ""),
    set: String(row.set || ""),
    copies: [{ sku: String(row.sku || "") }],
    pricePence: toPence(row.price),
    comps: {
      pence: toPence(c.price),
      confidence: c.confidence || null,
      decision: c.decision || null,
      evidence: (Array.isArray(c.evidence) ? c.evidence : []).slice(0, 200).map((e) => ({
        title: String(e?.title || ""), price: pounds(e?.price) ?? 0, postage: pounds(e?.postage) ?? 0,
        total: pounds(e?.total) ?? ((pounds(e?.price) ?? 0) + (pounds(e?.postage) ?? 0)),
        counted: !!e?.counted, reasonCode: e?.reason_code || null
      }))
    }
  };
}

/** What recordFeedback() takes for a rule saved from CardCropper. */
export function cropperRuleArgs(row, rule, comment, key) {
  return { ...ruleFeedbackArgs(cropperLabRow(row), rule, comment, { query: key }), surface: "cardcropper" };
}

/**
 * A 👍 / 👎 (or a clear) from CardCropper. Built on the rule args so the row
 * and the evidence are carried the same way; the verdict and reason are the
 * caller's. `key` is the card's rule key, so the latest vote per card wins.
 */
export function cropperVoteArgs({ verdict, reason = null, comment = null, row = {}, key = null }) {
  const base = ruleFeedbackArgs(cropperLabRow(row), null, comment, { query: key || row.rule_key || null });
  return { ...base, verdict, reason: verdict === "down" ? reason : null, comment, surface: "cardcropper" };
}
