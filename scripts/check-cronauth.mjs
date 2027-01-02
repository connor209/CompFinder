// Who may run a nightly job (apps/app/lib/cron-auth.js). Born from the
// platform review of 2026-11-26: the listings sync, the price pull and the lab
// sale sweep ran for ANYONE when CRON_SECRET was unset, across every account.
import { readFileSync } from "node:fs";
import { cronRefusal } from "../apps/app/lib/cron-auth.js";
import { syncOrder, syncPrices } from "../apps/app/lib/pricesync.js";

let fails = 0, n = 0;
const eq = (label, got, want) => {
  n++;
  if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.error(`✗ ${label}\n    got  ${JSON.stringify(got)}\n    want ${JSON.stringify(want)}`); }
};
const req = (auth) => ({ headers: { get: (k) => (k === "authorization" ? auth : null) } });

eq("the right bearer runs", cronRefusal(req("Bearer s3"), "s3"), null);
eq("a wrong one is 401", cronRefusal(req("Bearer nope"), "s3")?.status, 401);
eq("none is 401", cronRefusal(req(null), "s3")?.status, 401);
eq("an UNSET secret refuses everyone — it never means open", cronRefusal(req("Bearer "), "")?.status, 503);
eq("…including a request with no header at all", cronRefusal(req(null), undefined)?.status, 503);

for (const p of ["cron/sync", "cron/prices", "lab/sweep"]) {
  const src = readFileSync(new URL(`../apps/app/app/api/${p}/route.js`, import.meta.url), "utf8");
  eq(`${p} goes through cronRefusal`, /cronRefusal\(request\)/.test(src), true);
  eq(`${p} has no "only when set" branch of its own`, /if \(secret\b/.test(src), false);
}

// The nightly prices: Pokémon first, and a game that missed out goes next.
{
  const now = Date.parse("2026-12-29T04:36:00Z"), S = (game, last_run_at, last_error = null) => ({ game, last_run_at, last_error });
  const all = [S("magic", "2026-12-28T04:38:00Z"), S("yugioh", "2026-11-14T04:40:00Z"), S("pokemon", "2026-12-27T04:38:00Z"), S("lorcana", null)];
  eq("Pokémon, then whoever has waited longest", syncOrder(all, { now }).map((s) => s.game), ["pokemon", "lorcana", "yugioh", "magic"]);
  const later = [S("pokemon", "2026-12-29T04:38:00Z"), S("magic", "2026-12-29T04:39:00Z", "download failed"), S("yugioh", "2026-11-14T04:40:00Z")];
  eq("the next run leaves out what is done and tries a failure again", syncOrder(later, { now: now + 3600000, skipFresh: true }).map((s) => s.game), ["yugioh", "magic"]);
  let t = 0;
  const db = { from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: all }) }) }) };
  const got = await syncPrices(db, { startByMs: 150, clock: () => t, pull: async (_, s) => { t += 100; return { game: s.game, ok: true }; } });
  eq("nothing is started without time to finish", got.map((r) => [r.game, !!r.waiting]), [["pokemon", false], ["lorcana", false], ["yugioh", true], ["magic", true]]);
  const crons = JSON.parse(readFileSync(new URL("../apps/app/vercel.json", import.meta.url), "utf8")).crons.filter((c) => c.path === "/api/cron/prices");
  const src = readFileSync(new URL("../apps/app/app/api/cron/prices/route.js", import.meta.url), "utf8");
  const num = (re) => Number(src.match(re)?.[1]);
  eq("the nightly run uses its thirteen minutes, and leaves 150 seconds for the last game",
    [num(/maxDuration = (\d+)/), num(/maxDuration = (\d+)/) * 1000 - num(/START_BY_MS = (\d+)/), /startByMs: START_BY_MS/.test(src)], [800, 150000, true]);
  eq("three runs a night, in three different hours", new Set(crons.map((c) => c.schedule.split(" ")[1])).size, 3);
}

if (fails) { console.error(`\n${fails} of ${n} cron-auth checks failed.`); process.exit(1); }
console.log(`✓ ${n} cron-auth checks pass.`);
