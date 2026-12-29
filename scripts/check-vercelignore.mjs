// Each app's Vercel "ignoreCommand" (its vercel.json) may only
// ever exit 0 (skip) or 1 (build). Anything else fails the deployment — and
// when the commit it diffs against is missing from Vercel's shallow clone,
// `git diff` exits 128. That is what failed EVERY Last Comp deploy from
// 2026-10-10 to 2026-11-26: the last good deploy's SHA never moved on, so
// every later build compared against a commit the clone didn't have.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

let fails = 0, n = 0;
const eq = (label, got, want) => {
  n++;
  if (JSON.stringify(got) !== JSON.stringify(want)) { fails++; console.error(`✗ ${label}\n    got  ${JSON.stringify(got)}\n    want ${JSON.stringify(want)}`); }
};
for (const app of ["app", "public"]) {
const dir = new URL(`../apps/${app}/`, import.meta.url);
const conf = JSON.parse(readFileSync(new URL("vercel.json", dir), "utf8")), cmd = conf.ignoreCommand;
// A build the ignoreCommand skips still counts towards Vercel's 100 a day, twice a push. No deployment at all doesn't.
eq(`${app}: only main makes a deployment`, conf.git?.deploymentEnabled, { main: true, "**": false });
const run = (env) => {
  try { execFileSync("sh", ["-c", cmd], { cwd: dir, env: { ...process.env, ...env }, stdio: "ignore" }); return 0; }
  catch (e) { return e.status; }
};
// Git's empty tree: everything here has changed since it.
const EMPTY = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
eq(app + ": a preview is never built", run({ VERCEL_ENV: "preview" }), 0);
eq(app + ": a previous SHA the clone doesn't have means BUILD, not a failed deploy", run({ VERCEL_ENV: "production", VERCEL_GIT_PREVIOUS_SHA: "deadbeefdeadbeefdeadbeefdeadbeefdeadbeef" }), 1);
eq(app + ": nothing changed since HEAD means skip", run({ VERCEL_ENV: "production", VERCEL_GIT_PREVIOUS_SHA: "HEAD" }), 0);
eq(app + ": a change since the last deploy means build", run({ VERCEL_ENV: "production", VERCEL_GIT_PREVIOUS_SHA: EMPTY }), 1);
eq(app + ": any error ends as 1, never 128", /\|\| exit 1$/.test(cmd), true);
// Vercel refuses the whole deployment over a longer one, before it builds.
eq(app + ": it fits Vercel's 256 characters", cmd.length <= 256, true);
}

if (fails) { console.error(`\n${fails} of ${n} Vercel ignore checks failed.`); process.exit(1); }
console.log(`✓ ${n} Vercel ignore checks pass.`);
