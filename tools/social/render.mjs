/**
 * Draws the day's pictures.
 *
 *   node tools/social/render.mjs --placeholder            # the templates, nothing filled in
 *   node tools/social/render.mjs --data day.json --out dir
 *
 * A picture with anything unfilled, or text that won't fit, is HELD: not
 * written, named with the reason, and the exit code says so.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { PLACEHOLDER, daySet, unfilled } from "./templates.mjs";

/** Runs in the page: shrink each data-fit element to its line count and width, then report what still doesn't fit. */
function settle() {
  const bad = [];
  const over = (el) => {
    const max = Number(el.dataset.fit), lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.25;
    return el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().height > lh * max + lh * 0.45;
  };
  for (const el of document.querySelectorAll("[data-fit]")) {
    if (getComputedStyle(el).display === "inline") el.style.display = "block";
    const start = parseFloat(getComputedStyle(el).fontSize);
    let size = start;
    while (over(el) && size > start * 0.5) el.style.fontSize = `${size -= 2}px`;
    if (over(el)) bad.push(el.textContent.trim().slice(0, 40));
  }
  const root = document.querySelector(".a"), box = root.getBoundingClientRect(), pad = parseFloat(getComputedStyle(root).paddingLeft), low = parseFloat(getComputedStyle(root).paddingBottom);
  for (const el of root.querySelectorAll("p,h1,h2,b,strong,span,img,footer")) {
    const r = el.getBoundingClientRect();
    if (r.right > box.right - pad + 3 || r.bottom > box.bottom - low + 3) bad.push(`${el.tagName} runs off: ${el.textContent.trim().slice(0, 40)}`);
  }
  for (const i of document.images) if (!i.naturalWidth) bad.push("a picture won't load");
  return bad;
}

export async function render(set, out, { placeholder = false } = {}) {
  const { chromium } = createRequire(import.meta.url)("playwright");
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(), held = [], made = [];
  try {
    for (const [name, html, [width, height]] of set) {
      const why = placeholder ? [] : unfilled(html);
      if (!why.length) {
        const p = await browser.newPage({ viewport: { width, height } });
        await p.setContent(html);
        await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode().catch(() => {}))]));
        why.push(...await p.evaluate(settle));
        if (!why.length) { const file = join(out, `${name}.png`); await p.screenshot({ path: file }); made.push(file); }
        await p.close();
      }
      if (why.length) held.push({ name, why });
    }
  } finally { await browser.close(); }
  return { made, held };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  const placeholder = process.argv.includes("--placeholder"), file = arg("--data");
  if (!placeholder && !file) { console.error("Give it --data day.json, or --placeholder."); process.exit(1); }
  const { made, held } = await render(daySet(placeholder ? PLACEHOLDER : JSON.parse(readFileSync(file, "utf8"))), arg("--out") || new URL("./out", import.meta.url).pathname, { placeholder });
  console.log(`${made.length} drawn, ${held.length} held`);
  held.forEach((h) => console.log(`  HELD ${h.name}: ${h.why.join("; ")}`));
  if (held.length) process.exitCode = 1;
}
