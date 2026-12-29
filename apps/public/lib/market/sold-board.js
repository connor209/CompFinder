/**
 * The front page's chart and its two lists, off the eBay sales the tracker keeps
 * (migration 054). Pure; scripts/build-set-boards.mjs reads and writes.
 *
 * These were Cardmarket's averages until 29 Dec 2026, and tapping a card opened
 * a different number: Blastoise ex at £129 on the front, £88.77 inside, and
 * The Rocket's Trap up 40% on the front, down 18% inside. The price is the one
 * the card page leads with, and the move is soldMove(), which that page prints.
 */
import { playable } from "../play-pick.js";
import { soldMove } from "../sold-stats.js";
import { LANES, laneForDate } from "./facts.js";

/** Sales needed on each side of the 30 days. On four, a Pikachu & Zekrom was "up 371%". */
export const MIN_SIDE = 8;
const DAY = 86400000, SIZE = 25, PER_NAME = 2, MOVED = 0.03;

/** Two of a name at most, or Charizard owns it. */
function spread(cards) {
  const seen = new Map();
  return cards.filter((c) => { const n = (seen.get(c.name) || 0) + 1; seen.set(c.name, n); return n <= PER_NAME; }).slice(0, SIZE);
}

/** `items` are post_items rows, `looks` id to its sold_cards row: the cards whose sales are worth reading. */
export function chartCards(items, looks, now = Date.now()) {
  const released = new Map(items.map((x) => [x.id, x.released]));
  return playable(items, looks, now).map((c) => ({ ...c, lane: laneForDate(released.get(c.id)), lookedAt: Date.parse(looks.get(c.id).looked_at) }));
}

/** `sales` is card id to its UK sales, [{ sold_on, pence }]. Null when no card has enough of them. */
export function soldBoards(cards, sales) {
  const moved = cards.flatMap(({ lookedAt, ...c }) => {
    // Measured from the day it was looked up, over the 90 days a card page shows.
    const mine = (sales.get(c.id) || []).map((s) => ({ t: Date.parse(s.sold_on), pence: s.pence })).filter((s) => s.t <= lookedAt && lookedAt - s.t <= 90 * DAY);
    const m = soldMove(mine, lookedAt, MIN_SIDE);
    return m ? [{ ...c, pct: Math.round(m.pct * 10000) / 10000 }] : [];
  });
  if (!moved.length) return null;
  const board = (xs) => ({
    up: spread(xs.filter((c) => c.pct >= MOVED).sort((a, b) => b.pct - a.pct || a.id - b.id)),
    down: spread(xs.filter((c) => c.pct <= -MOVED).sort((a, b) => a.pct - b.pct || a.id - b.id)),
    dear: spread([...xs].sort((a, b) => b.pence - a.pence || a.id - b.id))
  });
  const boards = { all: board(moved) }, days = moved.map((c) => c.at).sort();
  for (const lane of Object.keys(LANES)) boards[lane] = board(moved.filter((c) => c.lane === lane));
  return { cards: moved.length, from: days[0], to: days.at(-1), boards };
}
