/**
 * What moved in a collection since the last visit. Kept on the visitor's own
 * device beside the collection itself, and sent nowhere.
 *
 * Two days are kept: the last one the page was opened on, and the one before.
 * Today is always compared with the one before, so opening it five times in an
 * afternoon gives the same answer five times.
 *
 * Only a price moving is a move. A row counts if it was there both times with
 * the same quantity and condition and the same KIND of price: a card that went
 * from a guide price to a UK sold one is priced differently, not worth more.
 * Your own figure is yours to change, so it never counts either.
 */
import { CONDITIONS, unitValue } from "./collection.js";
import { labelOf } from "./printings.js";

const VISITS = "lc-visits";
const DAY = 86400000;
const KINDS = { nm: "UK sold, near mint", played: "UK sold, played", uk: "UK sold", world: "UK sold", guide: "guide price" };
/** Not set used to be put down as NM. Where that changes the price, the kind of price changes too. */
const sameCondition = (a, b) => a === b || [a, b].every((c) => c === "NM" || c === "Unknown");
/** Past two and a half times either way it's a bad average, as on the market pages. */
const TOO_FAR = 2.5;

/** The visitor's own calendar day, or "since Tuesday" is wrong around midnight. */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function rowOf(h, live) {
  const c = live.get(h.id);
  const v = unitValue(h, c);
  if (v.pence == null || v.from === "own" || v.from === "range") return null;
  return { key: h.key, id: h.id, qty: h.qty, condition: h.condition, printing: h.printing || "plain", pence: v.pence, kind: v.band ? v.band : v.from === "sold" ? (c.soldUk || (h.printing && h.printing !== "plain") ? "uk" : "world") : "guide" };
}
export const snapshot = (holdings, live) => holdings.map((h) => rowOf(h, live)).filter(Boolean);

function cleanVisit(v) {
  if (!/^\d{4}-\d\d-\d\d$/.test(v?.date || "") || !Array.isArray(v.rows)) return null;
  return { date: v.date, rows: v.rows.filter((r) => r && typeof r.key === "string" && r.id > 0 && r.qty > 0 && r.pence > 0 && KINDS[r.kind] && CONDITIONS.includes(r.condition)) };
}
export const cleanVisits = (v) => ({ prev: cleanVisit(v?.prev), last: cleanVisit(v?.last) });

/** Today's prices written in. Yesterday's become the ones to compare with. */
export function rollVisits(visits, rows, day, held = null) {
  const { prev, last } = cleanVisits(visits);
  let before = !last || last.date > day ? null : last.date === day ? prev : last;
  if (before && before.date >= day) before = null;
  // A card taken out of the collection isn't remembered here either.
  if (before && held) before = { ...before, rows: before.rows.filter((r) => held.has(r.key)) };
  return { prev: before, last: { date: day, rows } };
}

/** Null when there is nothing fair to compare. */
export function compareVisits(prev, holdings, live) {
  if (!prev) return null;
  const then = new Map(prev.rows.map((r) => [r.key, r]));
  const cards = new Map();
  const t = { date: prev.date, deltaPence: 0, wasPence: 0, compared: 0, total: 0, doubted: 0 };
  for (const h of holdings) {
    t.total += h.qty;
    const now = rowOf(h, live), was = then.get(h.key);
    if (!now || !was || was.id !== h.id || was.qty !== h.qty || !sameCondition(was.condition, h.condition) || (was.printing || "plain") !== now.printing || was.kind !== now.kind) continue;
    if (now.pence > was.pence * TOO_FAR || now.pence * TOO_FAR < was.pence) { t.doubted += h.qty; continue; }
    t.compared += h.qty;
    t.wasPence += was.pence * h.qty;
    t.deltaPence += (now.pence - was.pence) * h.qty;
    const id = `${h.id}-${now.printing}-${was.pence}`;
    const c = cards.get(id) || { id, q: h.q, name: h.name, number: h.number, set: h.set, version: now.printing === "plain" ? null : labelOf(now.printing), image: h.image || live.get(h.id)?.image, qty: 0, wasPence: was.pence, pence: now.pence, source: KINDS[now.kind] };
    cards.set(id, { ...c, qty: c.qty + h.qty });
  }
  if (!t.compared) return null;
  // Under a pound, or half a percent, is prices breathing.
  const flat = Math.abs(t.deltaPence) < Math.max(100, t.wasPence * 0.005);
  const movers = [...cards.values()].map((c) => ({ ...c, deltaPence: (c.pence - c.wasPence) * c.qty }))
    .filter((c) => Math.abs(c.deltaPence) >= 100 && Math.abs(c.pence / c.wasPence - 1) >= 0.01)
    .sort((a, b) => Math.abs(b.deltaPence) - Math.abs(a.deltaPence)).slice(0, 3);
  return { ...t, flat, movers };
}

/** "yesterday", "Tuesday", "16 December": the day, as you'd say it. */
export function dayWords(date, day) {
  const d = new Date(`${date}T00:00:00Z`);
  const ago = Math.round((Date.parse(`${day}T00:00:00Z`) - d) / DAY);
  const say = (o) => d.toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
  if (ago === 1) return "yesterday";
  if (ago < 7) return say({ weekday: "long" });
  return say({ day: "numeric", month: "long", ...(date.slice(0, 4) === day.slice(0, 4) ? {} : { year: "numeric" }) });
}

export function readVisits() { try { return cleanVisits(JSON.parse(localStorage.getItem(VISITS) || "null")); } catch { return cleanVisits(null); } }
export function writeVisits(v) { try { localStorage.setItem(VISITS, JSON.stringify(v)); } catch { /* full, or private browsing: no comparison next time */ } }
export function forgetVisits() { try { localStorage.removeItem(VISITS); } catch { /* nothing kept */ } }
