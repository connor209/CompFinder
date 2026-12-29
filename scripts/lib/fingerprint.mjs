/** One short code for some files and everything of ours they import, so a job can tell when the code it depends on has changed. */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");

export function filesBehind(entries) {
  const seen = new Set(), todo = entries.map((e) => join(ROOT, e));
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const m of readFileSync(f, "utf8").matchAll(/(?:\bfrom|\bimport|\brequire\()\s*["']([^"']+)["']/g)) {
      if (m[1].startsWith(".")) todo.push(join(dirname(f), m[1]));
      else if (m[1].startsWith("@compfinder/core/")) todo.push(join(ROOT, "packages/core", m[1].slice(17)));
    }
  }
  return [...seen].map((f) => relative(ROOT, f)).sort();
}

export function fingerprint(entries) {
  const h = createHash("sha256");
  for (const f of filesBehind(entries)) h.update(f).update(readFileSync(join(ROOT, f)));
  return h.digest("hex").slice(0, 16);
}
