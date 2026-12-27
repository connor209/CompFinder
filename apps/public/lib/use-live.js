"use client";
import { useEffect, useState } from "react";

const chunk = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/** Current prices for a list of card ids, as a Map. Asks again only for ids it hasn't seen. */
export function useLive(ids) {
  const [live, setLive] = useState(() => new Map());
  const [state, setState] = useState("idle");
  const missing = ids.filter((id) => !live.has(id)).sort((a, b) => a - b).join(",");
  useEffect(() => {
    if (!missing) { setState("ready"); return undefined; }
    let alive = true;
    setState("loading");
    Promise.all(chunk(missing.split(","), 60).map((c) => fetch(`/api/cards?ids=${c.join(",")}`).then((r) => r.json()).catch(() => null)))
      .then((all) => {
        if (!alive) return;
        const failed = all.some((r) => !r?.ok);
        const got = all.flatMap((r) => r?.cards || []);
        if (got.length) setLive((m) => new Map([...m, ...got.map((c) => [c.id, c])]));
        setState(failed ? "error" : "ready");
      });
    return () => { alive = false; };
  }, [missing]);
  return { live, state };
}
