/** Small helpers for the nightly jobs that talk to Supabase over REST. */

/** `call` retries what is worth retrying and throws with `.status` on the rest. */
export function makeRest(url, key) {
  const base = String(url || "").replace(/\/+$/, "");
  const head = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  async function call(path, init = {}) {
    let last;
    for (let i = 0; i < 4; i++) {
      try {
        const res = await fetch(`${base}/rest/v1/${path}`, { ...init, headers: { ...head, ...(init.headers || {}) }, signal: AbortSignal.timeout(30000) });
        if (res.ok) return !init.method || init.method === "GET" || init.rows ? await res.json() : null;
        const body = await res.text();
        last = Object.assign(new Error(`HTTP ${res.status} ${body.slice(0, 200)}`), { status: res.status, missing: /PGRST205|42P01/.test(body) || (res.status === 404 && body.trim() === "{}") });
        if (res.status < 500 && res.status !== 429) break;
      } catch (err) { last = err; }
      await new Promise((r) => setTimeout(r, 700 * (i + 1)));
    }
    throw last;
  }

  /** Every row, by walking the key rather than an offset, so nothing is missed or repeated. */
  async function keyset(table, select, filter = "", col = "cardmarket_id") {
    const out = [];
    let after = 0;
    for (;;) {
      const page = await call(`${table}?select=${select}${filter && `&${filter}`}&${col}=gt.${after}&order=${col}.asc&limit=1000`);
      if (!page.length) return out;
      out.push(...page);
      after = page[page.length - 1][col];
    }
  }

  const upsert = (table, body, on) => call(`${table}?on_conflict=${on}`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(body) });
  const remove = (table, filter) => call(`${table}?${filter}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
  /** The rows it changed, so a caller can tell whether it was the one to change them. */
  const patch = (path, body) => call(path, { method: "PATCH", rows: true, headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
  return { call, keyset, upsert, remove, patch };
}

export async function pool(items, size, work) {
  const out = []; let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < items.length) { const i = next++; out[i] = await work(items[i]); } }));
  return out;
}

export const chunks = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
