// Every script Actions runs must at least start. The new cards step died on
// 2026-12-28 because a merge declared `report` twice: no test imports that
// file, so nothing noticed until it ran at 05:20.
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const files = execFileSync("git", ["ls-files", "scripts/*.mjs", "scripts/**/*.mjs", "tools/**/*.mjs"], { encoding: "utf8" })
  .trim().split("\n").filter(Boolean);
if (files.length < 50) { console.error(`check-parse: only ${files.length} scripts found`); process.exit(1); }

const bad = [];
const left = [...new Set(files)];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let f = left.pop(); f; f = left.pop()) {
    try { await run(process.execPath, ["--check", f]); }
    catch (e) { bad.push(`${f}: ${String(e.stderr).split("\n").find((l) => /Error/.test(l)) || e.message}`); }
  }
}));
for (const b of bad) console.error(`  FAIL ${b}`);
console.log(`check-parse: ${files.length} scripts, ${bad.length} that can't start`);
process.exit(bad.length ? 1 : 0);
