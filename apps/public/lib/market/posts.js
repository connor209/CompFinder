/**
 * What to post, when, and the words that go with it.
 *
 * Three posts a day off a fixed week, so there is always something to say and
 * no two posts in a week are the same list. Each is drawn from that day's
 * snapshot: the picture (app/post/…) and the captions both come from
 * buildPost(), so they cannot disagree.
 *
 * WHAT A POST NEVER HAS: an eBay link, so it isn't an advert and needs no
 * #Ad label; a prediction; a set's logo; or a figure without its date. Card
 * pictures are on them by decision (27 Dec 2026).
 */
import { LANES } from "./facts.js";
import { longDate, money, pctText } from "./format.js";
import { fit } from "../share-card.js";

/** UK times. Sunday is 0, as Date says. */
export const SLOTS = ["08:00", "12:30", "18:30"];
export const WEEK = {
  1: ["movers", "vintage-up", "vintage-down"],
  2: ["set", "mid-era-up", "mid-era-down"],
  3: ["not-counted", "modern-up", "modern-down"],
  4: ["fallers", "artist", "month-up"],
  5: ["movers", "sleepers", "mid-era-month"],
  6: ["modern-month", "artist-2", "vintage-month"],
  0: ["index", "set-2", "month-down"]
};
export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const day = (date) => new Date(`${date}T12:00:00Z`);
/** Whole weeks since a Monday, so artists and sets take turns week by week. */
const weekNo = (date) => Math.floor((day(date).getTime() / 86400000 - 4) / 7);

const rowOf = (r) => ({ id: r.id, name: r.name, image: r.image || null, sub: [r.number, r.set].filter(Boolean).join(" · "), left: r.wasPence != null && r.pct != null ? `${money(r.wasPence)} → ${money(r.pence)}` : money(r.pence), pct: r.pct });

function lane(key, win, dir) {
  const l = LANES[key];
  const what = dir === "up" ? "risers" : "fallers";
  const span = win === "week" ? "this week" : "this month";
  return {
    title: `${l ? `${l.label} ` : "Biggest "}${what}`, eyebrow: `${l ? `${l.span} · ` : ""}${win === "week" ? "7 days" : "30 days"}`,
    rows: (s) => s.boards[l ? key : "all"][win][dir].map(rowOf), path: l ? `/market/${key}` : "/market/movers",
    hook: `${l ? `${l.label} Pokémon cards` : "The Pokémon cards"} that ${dir === "up" ? "climbed" : "dropped"} most ${span}`
  };
}

const KINDS = {
  movers: lane(null, "week", "up"), fallers: lane(null, "week", "down"),
  "month-up": lane(null, "month", "up"), "month-down": lane(null, "month", "down"),
  "vintage-up": lane("vintage", "week", "up"), "vintage-down": lane("vintage", "week", "down"), "vintage-month": lane("vintage", "month", "up"),
  "mid-era-up": lane("mid-era", "week", "up"), "mid-era-down": lane("mid-era", "week", "down"), "mid-era-month": lane("mid-era", "month", "up"),
  "modern-up": lane("modern", "week", "up"), "modern-down": lane("modern", "week", "down"), "modern-month": lane("modern", "month", "up"),
  sleepers: { title: "Sleeper cards", eyebrow: "Up at every step · 3 months", rows: (s) => s.sleepers.map(rowOf), path: "/market/sleepers", hook: "Cards that have climbed quietly for three months" },
  "not-counted": { title: "Spikes we didn't believe", eyebrow: "7 days · not on our boards", rows: (s) => s.refused.map((r) => ({ ...rowOf(r), sub: r.why, doubt: true })), path: "/market#not-counted", hook: "These look like huge price moves. They aren't" }
};

function indexPost(s) {
  const rows = Object.values(LANES).map((l) => {
    const pts = s.index[l.key]?.points || [];
    const last = pts.at(-1)?.value, back = pts.at(-5)?.value;
    return last && back ? { name: l.label, sub: `${l.span} · ${s.index[l.key].size} dearest cards`, left: "four weeks", pct: last / back - 1 } : null;
  }).filter(Boolean);
  return { title: "Vintage v mid-era v modern", eyebrow: "The four-week scoreboard", rows, path: "/market", hook: "Which era of Pokémon cards is winning?", min: 3 };
}

/** The nth artist or set for the week: the ones with a real move, taken in turn. */
function turn(list, date, offset) {
  const ok = list.filter((x) => x.month != null && x.top.length >= 5);
  return ok.length ? ok[(weekNo(date) * 2 + offset) % ok.length] : null;
}
function groupPost(g, path, what) {
  return g && {
    title: g.name, eyebrow: `${what} · ${g.cards} cards · ${money(g.totalPence)} together`, rows: g.top.map(rowOf), path,
    hook: `${g.name}: the dearest cards${g.month != null ? ` (typical card ${pctText(g.month)} this month)` : ""}`
  };
}

/**
 * One post, or null when that day's data can't fill it. Fewer than three
 * rows is not a list, and a board padded to five is a board with junk on it.
 */
export function buildPost(s, kind) {
  let k = Object.hasOwn(KINDS, kind) ? KINDS[kind] : null;
  if (kind === "index") k = indexPost(s);
  if (kind === "artist" || kind === "artist-2") { const a = turn(s.artists.slice(0, 40), s.asOf, kind === "artist" ? 0 : 1); k = groupPost(a, `/artist/${a?.slug}`, "Artist spotlight"); }
  else if (/^artist-/.test(kind)) { const a = s.artists.find((x) => x.slug === kind.slice(7)); k = groupPost(a, `/artist/${a?.slug}`, "Artist spotlight"); }
  if (kind === "set" || kind === "set-2") {
    const g = turn(s.sets.filter((x) => x.month != null).slice(0, 12), s.asOf, kind === "set" ? 0 : 1);
    k = groupPost(g, `/market/cards?set=${g?.slug}`, "Set on the move");
  }
  if (!k) return null;
  const rows = (typeof k.rows === "function" ? k.rows(s) : k.rows).slice(0, 5);
  if (rows.length < (k.min || 3)) return null;
  const post = { kind, asOf: s.asOf, title: k.title, eyebrow: k.eyebrow, hook: k.hook, path: k.path, rows };
  return { ...post, captions: captions(post) };
}

function captions(p) {
  const line = (r) => `${r.pct == null ? "" : `${pctText(r.pct)} `}${r.name} ${r.sub.split(" · ")[0]}`.trim();
  const lines = p.kind === "not-counted" ? p.rows.map((r) => `${pctText(r.pct)} ${r.name}: ${r.sub.charAt(0).toLowerCase()}${r.sub.slice(1)}`)
    : p.kind === "index" ? p.rows.map((r) => `${pctText(r.pct)} ${r.name}`) : p.rows.map(line);
  const basis = `Cardmarket averages to ${longDate(p.asOf)}. Past prices, not advice.`;
  // X charges for a post with a link in it and shows it to fewer people, so
  // the link goes in the first reply. Trimmed a row at a time to fit 280.
  let n = lines.length;
  const x = () => `${p.hook}:\n\n${lines.slice(0, n).join("\n")}\n\n${basis}`;
  while (n > 1 && [...x()].length > 280) n--;
  return {
    x: fit(x(), 280),
    long: `${/[.?!]$/.test(p.hook) ? p.hook : `${p.hook}.`}\n\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}\n\nEvery move is checked against the trend, the newest sales and what copies are listed for before it makes the list.\n\nPrices: ${basis}\nMore at ${printedPath(p.path)} (link in bio)\n\n#pokemontcg #pokemoncards #pokemoncommunity #tcguk #pokemoncollector`
  };
}

/** The address printed on the picture. A filter's address isn't one anybody would type. */
export const printedPath = (path) => `lastcomp.co.uk${/[?#]/.test(path || "") ? "/market" : path || ""}`;

/** The day's three posts, with the slot each goes out in. */
export function postsFor(s, date = s.asOf) {
  return WEEK[day(date).getUTCDay()].map((kind, i) => ({ slot: SLOTS[i], date, post: buildPost(s, kind), kind }));
}

/** When a UK wall-clock slot actually is. Summer time is asked of the clock, not worked out. */
export function slotTime(date, slot) {
  const utc = new Date(`${date}T${slot}:00Z`);
  const shown = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hourCycle: "h23" }).format(utc);
  return new Date(utc.getTime() - ((Number(shown) - utc.getUTCHours() + 24) % 24) * 3600000);
}

export default { WEEK, SLOTS, buildPost, postsFor, slotTime };
