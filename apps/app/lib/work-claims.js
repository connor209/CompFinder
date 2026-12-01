/**
 * Who is working on which CardUploader job — what a claim means.
 *
 * CardCropper runs on two computers under one Comp Finder account. A claim is
 * one job at one stage ("grading" or "pricing") held by one computer: opened
 * there, touched as work is done, finished when the stage is done. The other
 * computer is WARNED when it opens a job somebody else holds — never refused,
 * because a claim left open by mistake must not lock the other person out,
 * and a claim nobody has touched for STALE_MS reads as stale.
 *
 * Pure and framework-free (scripts/check-work-claims.mjs runs it).
 * work-claims-store.js is the only file naming the table (migration 051).
 */

export const STAGES = ["grading", "pricing"];
export const STATES = ["working", "done", "released"];
/** A claim untouched this long is stale: probably a window left open. */
export const STALE_MS = 2 * 60 * 60 * 1000;

const text = (v, max) => {
  const s = String(v ?? "").replace(/\u0000/g, "").trim();
  return s ? s.slice(0, max) : null;
};
const count = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v))));

/** What is wrong with a claim as sent, or null. */
export function claimProblem(c = {}) {
  if (!text(c.job_key, 200)) return "Which job? (job_key)";
  if (!STAGES.includes(c.stage)) return "The stage is grading or pricing.";
  if (!text(c.computer, 120)) return "Which computer? (computer)";
  if (c.state != null && !STATES.includes(c.state)) return "The state is working, done or released.";
  return null;
}

/**
 * The row a claim writes, key by key. Claiming a job resets started_at only
 * when the claim changes hands or starts again after being finished; a
 * heartbeat from the same computer keeps it.
 */
export function claimRow(c, { userId, prev = null, at = new Date() }) {
  const now = new Date(at).toISOString();
  const state = c.state || "working";
  const fresh = !prev || prev.computer !== text(c.computer, 120) || (prev.state !== "working" && state === "working");
  return {
    user_id: userId,
    job_key: text(c.job_key, 200),
    job_name: text(c.job_name, 200),
    stage: c.stage,
    state,
    who: text(c.who, 120),
    computer: text(c.computer, 120),
    done_count: count(c.done),
    total_count: count(c.total),
    started_at: fresh ? now : prev.started_at,
    updated_at: now,
    finished_at: state === "done" ? now : null
  };
}

/** Whether a working claim has gone quiet. */
export function isStale(row, now = Date.now()) {
  return row?.state === "working" && now - Date.parse(row.updated_at || 0) > STALE_MS;
}

/**
 * How a claim reads to `computer`: { mine, stale, warn, text }. `warn` is
 * true only for somebody ELSE's live claim — the one case worth stopping for.
 */
export function describeClaim(row, { computer = "", now = Date.now() } = {}) {
  if (!row) return null;
  const mine = row.computer === computer;
  const who = mine ? "you" : row.who || row.computer || "someone";
  const verb = row.stage === "grading" ? "graded" : "priced";
  const ing = row.stage === "grading" ? "grading" : "pricing";
  const progress = row.total_count ? ` (${row.done_count ?? 0} of ${row.total_count})` : "";
  if (row.state === "done") return { mine, stale: false, warn: false, text: `${verb} by ${who} ✓` };
  if (row.state === "released") return { mine, stale: false, warn: false, text: `${ing} left by ${who}${progress}` };
  const stale = isStale(row, now);
  return { mine, stale, warn: !mine && !stale, text: `${stale ? "stale: " : ""}${ing} by ${who}${progress}` };
}
