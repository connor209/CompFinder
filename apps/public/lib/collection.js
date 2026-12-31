/**
 * The wishlist and the collection, kept on the visitor's own device.
 *
 * No account, so nothing here is ever sent anywhere: the pages ask for prices
 * by card id and say nothing of quantities, costs or whose list it is. The
 * cost of that is a list on one device, which is why both can be saved to a
 * file and loaded back.
 *
 * Every read drops what it can't use. This is data from older builds, other
 * people's spreadsheets and hand-edited files as much as from this one.
 */
import { CONDITION_CODES } from "./condition-ask.js";
import { PRINTING_KEYS, labelOf, readPrinting } from "./printings.js";

const WATCH = "lc-watch";
const HOLD = "lc-portfolio";
export const LIMIT = 500;
export const CONDITIONS = ["Unknown", "NM", "LP", "MP", "HP", "Played", "DMG", "Graded"];
/** "Played" is what other apps' files say when they don't say how played. */
export const conditionLabel = (c) => (c === "Unknown" ? "Not set" : c);
const WORN = new Set(["LP", "MP", "HP", "Played", "DMG"]);
export const CHANGED = "lc-collection";

const int = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.round(Number(v)) : null);
const pence = (v) => { const n = int(v); return n != null && n >= 0 && n < 1e9 ? n : null; };
const text = (v) => (typeof v === "string" || typeof v === "number" ? String(v).slice(0, 160) : null);

function base(r) {
  const id = int(r?.id);
  if (!id || id < 1 || !text(r.name)) return null;
  return { id, q: text(r.q) || text(r.name), name: text(r.name), number: text(r.number), set: text(r.set), image: /^https:\/\//.test(r.image || "") ? r.image : null, added: text(r.added) || today() };
}
export const today = (d = new Date()) => d.toISOString().slice(0, 10);

export function cleanWatch(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).map((r) => { const b = base(r); return b && { ...b, targetPence: pence(r.targetPence) || null }; })
    .filter((r) => r && !seen.has(r.id) && seen.add(r.id)).slice(0, LIMIT);
}
export function cleanHoldings(list) {
  return (Array.isArray(list) ? list : []).map((r, i) => {
    const b = base(r);
    return b && { ...b, key: text(r.key) || `${b.id}-${i}-${b.added}`, qty: Math.min(9999, Math.max(1, int(r.qty) || 1)),
      condition: CONDITIONS.includes(r.condition) ? r.condition : "Unknown", said: r.said === true, printing: PRINTING_KEYS.includes(r.printing) ? r.printing : "plain", costPence: pence(r.costPence), ownPence: pence(r.ownPence) || null };
  }).filter(Boolean).slice(0, LIMIT);
}

function read(key, clean) { try { return clean(JSON.parse(localStorage.getItem(key) || "[]")); } catch { return []; } }
function write(key, list) {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch { return false; }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}
export const readWatch = () => read(WATCH, cleanWatch);
export const writeWatch = (list) => write(WATCH, cleanWatch(list));
export const readHoldings = () => read(HOLD, cleanHoldings);
export const writeHoldings = (list) => write(HOLD, cleanHoldings(list));

/**
 * What one copy is counted at: your own figure, then what it sells for on
 * eBay UK, then the guide. The source comes back with it, because those are
 * three different claims. A slab is never given a raw card's price, and a reverse
 * holo or a ball pattern is never given the ordinary copy's: it has its own, or a
 * "range" (the middle of what lists charge for that kind of card), or nothing.
 *
 * A copy takes the price for its own condition where enough of those sold (`band`), and
 * never another's: "Played" doesn't say how played, and eBay has nothing for damaged.
 * Everywhere else a worn card is at the price for every condition together, and `unadjusted` says
 * so: a percentage off would be made up, since the gap runs from nothing to nine times.
 * Near mint only takes the near mint price when the owner said it (`said`), because
 * every card added before 31 December 2026 was put down as NM without being asked.
 */
export function unitValue(h, live) {
  const v = plainValue(h, live), worn = WORN.has(h.condition);
  if (v.pence == null || v.from === "own") return v;
  const ordinary = v.from === "sold" && (!h.printing || h.printing === "plain");
  const band = CONDITION_CODES[h.condition], own = ordinary && (worn || h.said) ? live.byCondition?.[band] : null;
  if (own) return { pence: own, from: "sold", band };
  return worn ? { ...v, unadjusted: true } : v;
}
function plainValue(h, live) {
  if (h.ownPence) return { pence: h.ownPence, from: "own" };
  if (h.condition === "Graded") return { pence: null, from: "graded" };
  const v = live?.versions?.find((x) => x.printing === (h.printing || "plain")), range = v?.low ? { pence: Math.round((v.low + v.high) / 2), from: "range" } : null;
  if (h.printing && h.printing !== "plain") return v?.pence ? { pence: v.pence, from: "sold" } : range || { pence: null, from: "none" };
  if (live?.soldPence) return { pence: live.soldPence, from: "sold" };
  if (live?.guidePence) return { pence: live.guidePence, from: "guide" };
  return range || { pence: null, from: "none" };
}

/** Totals. Gain is only ever over cards carrying both a value and a cost. */
export function summarise(holdings, live) {
  const t = { cards: 0, valuePence: 0, costPence: 0, gainPence: 0, costed: 0, unvalued: 0, soldPence: 0, guidePence: 0, rangePence: 0, ownPence: 0, worn: 0, wornPence: 0 };
  let costedCost = 0;
  for (const h of holdings) {
    t.cards += h.qty;
    if (h.costPence != null) t.costPence += h.costPence * h.qty;
    const v = unitValue(h, live.get(h.id));
    if (v.pence == null) { t.unvalued += h.qty; continue; }
    t.valuePence += v.pence * h.qty;
    t[`${v.from}Pence`] += v.pence * h.qty;
    if (v.unadjusted) { t.worn += h.qty; t.wornPence += v.pence * h.qty; }
    if (h.costPence != null) { t.gainPence += (v.pence - h.costPence) * h.qty; t.costed += h.qty; costedCost += h.costPence * h.qty; }
  }
  t.gainPct = costedCost ? t.gainPence / costedCost : null;
  return t;
}

/**
 * What the cards held now were worth each week.
 *
 * Every card that is in the total is in the line, at the same price at the end,
 * so the two always agree. How it got there is that card and version's own eBay UK
 * sales, else the guide's (ordinary copies only). A rough guide or your own figure
 * has no history, so it is held level rather than left out.
 */
export function worthOverTime(holdings, weekly, live) {
  const t = { points: [], cards: 0, sales: 0, guide: 0, level: 0 }, lines = [];
  for (const h of holdings) {
    const v = unitValue(h, live.get(h.id));
    if (v.pence == null) continue;
    const printing = h.printing || "plain", sold = v.from === "sold" ? weekly.sold?.[h.id]?.[printing] : null;
    const past = sold || (printing === "plain" && ["sold", "guide"].includes(v.from) ? weekly.series[h.id] : null), end = past && [...past].reverse().find((x) => x);
    t.cards += h.qty;
    t[!end ? "level" : sold ? "sales" : "guide"] += h.qty;
    // A quiet week keeps the price before it (or after, at the start), so it
    // doesn't look like the collection losing a card.
    let at = past?.find((x) => x);
    lines.push(weekly.dates.map((_, i) => { at = past?.[i] || at; return (end && i < weekly.dates.length - 1 ? v.pence * at / end : v.pence) * h.qty; }));
  }
  if (t.sales + t.guide) t.points = weekly.dates.map((date, i) => ({ date, value: Math.round(lines.reduce((a, l) => a + l[i], 0)) }));
  return t;
}

/* ---- files ------------------------------------------------------------- */
const cell = (v) => {
  let s = v == null ? "" : String(v);
  // A name starting with = + - @ would run as a formula in Excel.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const pounds = (p) => (p == null ? "" : (p / 100).toFixed(2));
export function toCsv(holdings, live = new Map()) {
  const head = ["Name", "Number", "Set", "Quantity", "Condition", "Version", "Cost each", "Your value each", "Value each", "Value from", "Added", "Card ID"];
  const rows = holdings.map((h) => {
    const v = unitValue(h, live.get(h.id));
    return [h.name, h.number, h.set, h.qty, h.condition === "Unknown" ? "" : h.condition, labelOf(h.printing), pounds(h.costPence), pounds(h.ownPence), pounds(v.pence), v.from, h.added, h.id];
  });
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

export function parseCsv(textIn) {
  const out = [[]];
  let cur = "", quoted = false;
  const s = String(textIn).replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else quoted = false; } else cur += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { out[out.length - 1].push(cur); cur = ""; }
    else if (c === "\n") { out[out.length - 1].push(cur); cur = ""; out.push([]); }
    else if (c !== "\r") cur += c;
  }
  out[out.length - 1].push(cur);
  return out.filter((r) => r.some((v) => v.trim()));
}

const COLUMNS = {
  name: ["name", "productname", "cardname", "card", "product"],
  number: ["number", "cardnumber", "collectornumber", "no", "cardno"],
  set: ["set", "setname", "expansion", "edition"],
  qty: ["quantity", "qty", "count", "amount"],
  condition: ["condition", "cardcondition"],
  printing: ["version", "printing", "finish", "variant", "variance"],
  cost: ["costeach", "averagecostpaid", "averagecost", "pricepaid", "purchaseprice", "cost", "paid"],
  own: ["yourvalueeach"],
  grade: ["grade", "graded"],
  id: ["cardid"]
};
const amount = (v) => { const n = parseFloat(String(v ?? "").replace(/[^0-9.]/g, "")); return Number.isFinite(n) ? Math.round(n * 100) : null; };

export function readCondition(v, grade = "") {
  const g = String(grade).toLowerCase();
  if (/\b(psa|cgc|bgs|ace|sgc|tag)\b|\d/.test(g)) return "Graded";
  const s = String(v || "").toLowerCase();
  if (/\b(psa|cgc|bgs|ace|graded)\b/.test(s)) return "Graded";
  if (/damag|\bdmg\b|\bpoor\b|^po$/.test(s)) return "DMG";
  if (/heav|\bhp\b/.test(s)) return "HP";
  if (/moder|\bmp\b|\bgood\b|^gd$/.test(s)) return "MP";
  if (/light|\blp\b|excellent|^exc?$/.test(s)) return "LP";
  if (/\bplayed\b|^pl$/.test(s)) return "Played";
  if (/\bmint\b|\bnm\b|^m$/.test(s)) return "NM";
  return "Unknown";
}

/**
 * A spreadsheet of cards: ours, or anything with a name column. Rows with our
 * card id come back ready; the rest need matching by name, number and set.
 */
export function readCollectionCsv(textIn) {
  const [head, ...rows] = parseCsv(textIn);
  const keys = (head || []).map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([k, names]) => [k, names.map((n) => keys.indexOf(n)).find((i) => i >= 0) ?? -1]));
  if (at.name < 0) return { error: "That file has no Name column, so we can't tell which cards are in it." };
  const get = (r, k) => (at[k] >= 0 ? (r[at[k]] || "").trim().replace(/^'(?=[=+\-@])/, "") : "");
  return {
    rows: rows.map((r) => ({
      id: /^\d+$/.test(get(r, "id")) ? Number(get(r, "id")) : null,
      name: get(r, "name"), number: get(r, "number"), set: get(r, "set"),
      qty: Math.max(1, int(get(r, "qty")) || 1), condition: readCondition(get(r, "condition"), get(r, "grade")), printing: readPrinting(get(r, "printing")),
      costPence: get(r, "cost") ? amount(get(r, "cost")) : null, ownPence: get(r, "own") ? amount(get(r, "own")) : null
    })).filter((r) => r.name)
  };
}
