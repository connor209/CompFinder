/**
 * The tray: cards put aside for a post while looking round the site. On this
 * device only, and only switched on once somebody has signed in to the Studio.
 */
export const TRAY_CHANGED = "lc-tray";
const KEY = "lc-tray", ON = "lc-studio";
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private browsing */ } try { window.dispatchEvent(new Event(TRAY_CHANGED)); } catch { /* server */ } };

export const trayOn = () => get(ON) === "1";
export const switchTray = (on) => { put(ON, on ? "1" : null); if (!on) put(KEY, null); };
export function readTray() {
  try { const v = JSON.parse(get(KEY) || "[]"); return Array.isArray(v) ? v.filter((n) => Number.isSafeInteger(n) && n > 0).slice(0, 60) : []; } catch { return []; }
}
export const writeTray = (ids) => put(KEY, JSON.stringify([...new Set(ids)].slice(0, 60)));
