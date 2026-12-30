/**
 * Every name Last Comp's code uses is declared somewhere.
 *
 * `next build` doesn't look: it leaves an unknown name in the page, which then
 * throws when it is drawn. On 2026-12-30 a list was passed to CardScreen and
 * used one component further in, and every card with a price would have been an
 * error page. The parser is the one inside Next, so there is nothing to install.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const parser = require("next/dist/compiled/babel/parser"), found = require("next/dist/compiled/babel/traverse"), traverse = found.default || found;

const KNOWN = new Set([...Object.getOwnPropertyNames(globalThis),
  "window", "document", "location", "history", "localStorage", "sessionStorage", "navigator", "self", "matchMedia", "Image", "FileReader", "ClipboardItem", "HTMLElement", "IntersectionObserver", "ResizeObserver",
  "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "CSS", "FontFace", "Path2D", "VideoFrame", "VideoEncoder", "OffscreenCanvas", "createImageBitmap", "addEventListener", "removeEventListener", "alert", "confirm",
  "arguments", "undefined", "require", "module", "exports", "__dirname"]);

export function undeclared(code) {
  let names = [];
  traverse(parser.parse(code, { sourceType: "unambiguous", plugins: ["jsx"] }), { Program(path) { names = Object.keys(path.scope.globals); path.stop(); } });
  return names.filter((n) => !KNOWN.has(n));
}

assert.deepEqual(undeclared("export function A({ a }) { return <B a={a} />; } function B() { return <p>{a.length}</p>; }"), ["a"], "the fault it is here for");
assert.deepEqual(undeclared("import { x } from 'y'; const f = (z) => x(z) + Math.max(1); f(window);"), []);

const root = fileURLToPath(new URL("../apps/public/", import.meta.url)), bad = [];
let read = 0;
for (const dir of ["app", "lib"]) for (const f of readdirSync(root + dir, { recursive: true })) {
  if (!/\.m?js$/.test(f)) continue;
  read++;
  for (const n of undeclared(readFileSync(`${root}${dir}/${f}`, "utf8"))) bad.push(`${dir}/${f}: ${n}`);
}
assert.ok(read > 100);
assert.deepEqual(bad, [], `used but never declared:\n${bad.join("\n")}`);
console.log(`undeclared names: none in ${read} of Last Comp's files.`);
