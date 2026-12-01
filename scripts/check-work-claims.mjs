/**
 * Who is working on which CardUploader job (apps/app/lib/work-claims.js,
 * work-claims-store.js, /api/work-claims, migration 051).
 *
 *   node scripts/check-work-claims.mjs      (or: npm run check)
 *
 * Two people, two computers, one account, and the point is that they never
 * do the same job twice without knowing. What it pins:
 *
 * - Only somebody ELSE's live claim warns: your own does not, a finished or
 *   released one does not, and a stale one (untouched for STALE_MS) does not
 *   — a window left open must not keep warning the other person forever.
 * - A heartbeat from the same computer keeps started_at; the job changing
 *   hands, or being started again after it was finished, resets it.
 * - Against a fake database: a claim is one row per job per stage, the read
 *   names user_id, and a missing table degrades instead of throwing.
 * - Greps: the table is named in the store alone, and the route checks the
 *   session.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { claimProblem, claimRow, describeClaim, isStale, STALE_MS } from "../apps/app/lib/work-claims.js";
import { listClaims, saveClaim } from "../apps/app/lib/work-claims-store.js";

let failed = 0;
const ok = (name, cond, extra = "") => { if (!cond) { failed++; console.log(`FAIL  ${name}${extra ? " — " + extra : ""}`); } };
const eq = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const T0 = Date.parse("2026-12-01T14:00:00Z");
const base = { job_key: "job-9", job_name: "LI", stage: "grading", who: "Connor", computer: "CONNOR-PC", done: 23, total: 50 };

eq("a good claim", claimProblem(base), null);
ok("no job", claimProblem({ ...base, job_key: "" }) !== null);
ok("an unknown stage", claimProblem({ ...base, stage: "listing" }) !== null);
ok("no computer", claimProblem({ ...base, computer: " " }) !== null);
ok("an unknown state", claimProblem({ ...base, state: "paused" }) !== null);

const first = claimRow(base, { userId: "u1", at: T0 });
eq("a new claim starts now", [first.state, first.started_at, first.done_count, first.total_count], ["working", new Date(T0).toISOString(), 23, 50]);
const beat = claimRow({ ...base, done: 30 }, { userId: "u1", prev: first, at: T0 + 600000 });
eq("a heartbeat keeps the start", [beat.started_at, beat.updated_at, beat.done_count], [first.started_at, new Date(T0 + 600000).toISOString(), 30]);
const taken = claimRow({ ...base, who: "Brother", computer: "BRO-PC" }, { userId: "u1", prev: beat, at: T0 + 700000 });
eq("another computer taking it starts again", taken.started_at, new Date(T0 + 700000).toISOString());
const done = claimRow({ ...base, state: "done" }, { userId: "u1", prev: beat, at: T0 + 800000 });
ok("done records when", done.finished_at === new Date(T0 + 800000).toISOString());
const again = claimRow(base, { userId: "u1", prev: done, at: T0 + 900000 });
eq("started again after done", [again.started_at, again.finished_at], [new Date(T0 + 900000).toISOString(), null]);

const now = T0 + 60000;
eq("someone else's live claim warns", describeClaim(first, { computer: "BRO-PC", now }), { mine: false, stale: false, warn: true, text: "grading by Connor (23 of 50)" });
eq("your own does not", describeClaim(first, { computer: "CONNOR-PC", now }).warn, false);
eq("your own says you", describeClaim(first, { computer: "CONNOR-PC", now }).text, "grading by you (23 of 50)");
const later = T0 + STALE_MS + 1000;
ok("stale after STALE_MS", isStale(first, later) && !isStale(first, now));
eq("a stale claim does not warn", describeClaim(first, { computer: "BRO-PC", now: later }), { mine: false, stale: true, warn: false, text: "stale: grading by Connor (23 of 50)" });
eq("a finished one does not warn", describeClaim(done, { computer: "BRO-PC", now }), { mine: false, stale: false, warn: false, text: "graded by Connor ✓" });
eq("pricing reads as pricing", describeClaim(claimRow({ ...base, stage: "pricing", state: "done" }, { userId: "u1", at: T0 }), { computer: "X" }).text, "priced by Connor ✓");
ok("released does not warn", describeClaim(claimRow({ ...base, state: "released" }, { userId: "u1", at: T0 }), { computer: "X", now }).warn === false);

// --- the store, against a fake database ------------------------------------
function fakeDb({ missing = false } = {}) {
  const rows = [];
  const filters = [];
  const q = (op) => {
    const state = { op, eqs: [], ins: null, row: null };
    const api = {
      select() { return api; },
      eq(k, v) { state.eqs.push([k, v]); filters.push(k); return api; },
      in(k, v) { state.ins = [k, v]; return api; },
      gte() { return api; },
      order() { return api; },
      limit() { return api; },
      upsert(row) { state.op = "upsert"; state.row = row; return api; },
      then(res, rej) {
        if (missing) return Promise.resolve({ data: null, error: { code: "42P01", message: "relation work_claims does not exist" } }).then(res, rej);
        if (state.op === "upsert") {
          const i = rows.findIndex((r) => r.user_id === state.row.user_id && r.job_key === state.row.job_key && r.stage === state.row.stage);
          if (i >= 0) rows[i] = state.row; else rows.push(state.row);
          return Promise.resolve({ error: null }).then(res, rej);
        }
        let out = rows.filter((r) => state.eqs.every(([k, v]) => r[k] === v));
        if (state.ins) out = out.filter((r) => state.ins[1].includes(r[state.ins[0]]));
        return Promise.resolve({ data: out, error: null }).then(res, rej);
      }
    };
    return api;
  };
  return { rows, filters, from: (t) => { ok("only work_claims is read", t === "work_claims"); return q("select"); } };
}
const db = fakeDb();
await saveClaim(db, "u1", base, new Date(T0));
await saveClaim(db, "u1", { ...base, done: 40 }, new Date(T0 + 1000));
await saveClaim(db, "u1", { ...base, stage: "pricing", computer: "BRO-PC", who: "Brother" }, new Date(T0 + 2000));
await saveClaim(db, "u2", { ...base }, new Date(T0 + 3000));
eq("one row per job per stage per account", db.rows.length, 3);
eq("the heartbeat landed on the same row", db.rows.find((r) => r.user_id === "u1" && r.stage === "grading").done_count, 40);
const listed = await listClaims(db, "u1", ["job-9"]);
eq("a read is this account's only", listed.claims.map((r) => `${r.stage}:${r.computer}`).sort(), ["grading:CONNOR-PC", "pricing:BRO-PC"]);
ok("every read names user_id", db.filters.includes("user_id"));
const gone = fakeDb({ missing: true });
eq("before 051, a read degrades", await listClaims(gone, "u1", []), { ok: false, missing: true });
eq("before 051, a claim degrades", await saveClaim(gone, "u1", base), { ok: false, missing: true });

// --- greps -------------------------------------------------------------------
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (f === "node_modules" || f === ".next") continue; if (statSync(p).isDirectory()) walk(p); else if (/\.(js|mjs)$/.test(f)) files.push(p); } };
walk(new URL("../apps/app", import.meta.url).pathname);
const naming = files.filter((f) => /["'`]work_claims["'`]/.test(readFileSync(f, "utf8"))).map((f) => f.replace(/.*apps\/app\//, ""));
eq("work_claims is named in the store alone", naming, ["lib/work-claims-store.js"]);
const route = readFileSync(new URL("../apps/app/app/api/work-claims/route.js", import.meta.url), "utf8");
ok("the route checks the session", /auth\.getUser\(\)/.test(route) && /claimProblem/.test(route));

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log("check-work-claims: all good");
