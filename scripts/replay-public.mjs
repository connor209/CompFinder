/**
 * Prices the published cards offline, so a rule can be judged before and after
 * on the same sales.
 *
 *   node scripts/replay-public.mjs --fetch corpus.json              # collect, about a minute
 *   node scripts/replay-public.mjs corpus.json --json before.json   # price it, no network
 *   ...change the rule...
 *   node scripts/replay-public.mjs corpus.json --json after.json
 *   node scripts/diff-runs.mjs before.json after.json
 *
 * --fetch reads the sales out of the published card pages, which render from the
 * cache and never fill it: no token, no SoldComps request. probe-rules.mjs
 * reads the same file with --corpus. Prices go through priceCard(), so this is
 * what the page shows.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { priceCard } from "../apps/public/lib/price.js";
import PUBLISHED from "../apps/public/lib/published-cards.js";

const args = process.argv.slice(2);
const argOf = (n, d) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const BASE = argOf("--url", "https://www.lastcomp.co.uk").replace(/\/$/, "");

/** The `initial` prop a card page was rendered with, out of Next's inline data. */
function initialFrom(html) {
  let s = "";
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) s += JSON.parse(m[1]);
  const at = s.indexOf('"initial":{');
  if (at < 0) return null;
  const start = at + 10;
  let depth = 0, quoted = false, i = start;
  for (; i < s.length; i++) {
    const ch = s[i];
    if (quoted) { if (ch === "\\") i++; else if (ch === '"') quoted = false; }
    else if (ch === '"') quoted = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) break;
  }
  return JSON.parse(s.slice(start, i + 1));
}

async function collect(out) {
  const todo = [...PUBLISHED], got = {}, missing = [];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let c; (c = todo.pop());) {
      try {
        const r = await fetch(`${BASE}/card/${encodeURIComponent(c.q)}`, { signal: AbortSignal.timeout(30000) });
        const init = initialFrom(await r.text());
        if (init?.sold) got[c.q] = { card: init.card, res: { ok: true, ...init.sold } };
        else missing.push(`${c.q} (${r.status}, no cached sales)`);
      } catch (err) { missing.push(`${c.q} (${err.message})`); }
    }
  }));
  writeFileSync(out, JSON.stringify(got));
  console.log(`${Object.keys(got).length} of ${PUBLISHED.length} cards saved to ${out}`);
  if (missing.length) console.log(`Not in it:\n  ${missing.join("\n  ")}`);
}

function replay(file) {
  const rows = Object.entries(JSON.parse(readFileSync(file, "utf8"))).map(([q, { card, res }]) => {
    const p = priceCard({ ...card, q }, res.comps);
    const reasons = {};
    for (const e of p.excludedComps) reasons[e.exclusionReason] = (reasons[e.exclusionReason] || 0) + 1;
    const issues = p.pence == null ? ["no price"] : [];
    return { card: { ...card, q }, price: p.pence, used: p.used, confidence: p.rec?.confidence ?? null, lo: p.lo, hi: p.hi, wide: p.wide.pence, issues, reasons };
  });
  console.log(`${rows.length} cards, ${rows.filter((r) => r.price != null).length} priced`);
  const out = argOf("--json", null);
  if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
}

const fetchTo = argOf("--fetch", null);
if (fetchTo) await collect(fetchTo);
else if (args[0] && !args[0].startsWith("--")) replay(args[0]);
else console.log("usage: replay-public.mjs --fetch corpus.json | corpus.json --json out.json");
