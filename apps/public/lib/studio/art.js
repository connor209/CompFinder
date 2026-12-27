/**
 * Pictures for the pictures. Only from the places our own table points at,
 * always as JPEG or PNG (Satori can't draw WEBP), and never fatal: a card whose
 * picture won't load is drawn as a blank card.
 */
import { DRAWABLE_TYPES } from "../share-card.js";

const HOSTS = new Set(["assets.tcgdex.net", "images.pokemontcg.io", "tcgplayer-cdn.tcgplayer.com"]);
const KEEP = 160;
const kept = new Map();

/** The smallest file that will still be sharp at `width` pixels. */
export function artUrl(url, width) {
  if (typeof url !== "string") return null;
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" || !HOSTS.has(u.hostname)) return null;
  if (u.hostname === "assets.tcgdex.net") return url.replace(/\/(?:low|high)\.(?:webp|png|jpg)$/i, width > 250 ? "/high.jpg" : "/low.jpg");
  if (u.hostname === "tcgplayer-cdn.tcgplayer.com") return url.replace(/_(?:200w|400w|in_1000x1000)\.jpg$/i, width > 400 ? "_in_1000x1000.jpg" : "_400w.jpg");
  return url;
}

export async function loadArt(url, width) {
  const src = artUrl(url, width);
  if (!src) return null;
  if (kept.has(src)) { const hit = kept.get(src); kept.delete(src); kept.set(src, hit); return hit; }
  for (let i = 0; i < 2; i++) {
    try {
      const res = await fetch(src, { signal: AbortSignal.timeout(6000) });
      if (res.status === 404 || res.status === 403) return null;
      const type = (res.headers.get("content-type") || "").split(";")[0].trim();
      if (!res.ok || !DRAWABLE_TYPES.includes(type)) continue;
      const data = `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
      kept.set(src, data);
      if (kept.size > KEEP) kept.delete(kept.keys().next().value);
      return data;
    } catch { /* one more go, then a blank card */ }
  }
  return null;
}
