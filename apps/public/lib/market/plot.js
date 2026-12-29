/**
 * The front page's chart, where the cards are the points: across is how far a
 * card moved this month, up is what it costs. Both are eBay UK sold prices, from
 * sold-board.js.
 *
 * Which cards go on it is decided here, in order: the month's risers, fallers
 * and the dearest cards take turns, and one that would land on a card already
 * placed is left off. A phone has room for fewer, so each point says whether it
 * is on that one too. Nothing is ever nudged to fit: a card's place is a fact.
 *
 * Positions are 0 to 1 inside the plot, which the CSS insets by half a card.
 */
export const STEADY = 0.01;
const PRICES = [100, 300, 1000, 3000, 10000, 30000, 100000, 300000, 1000000];
const MOVES = [0.02, 0.05, 0.1, 0.2, 0.4, 0.8, 1.6];
// The plot's size inside that inset, and the room one card and its price take.
const DESK = { w: 1080, h: 540, cw: 90, ch: 142, max: 18 };
const PHONE = { w: 296, h: 400, cw: 60, ch: 96, max: 9 };

// Square root, so one card up 90% doesn't squash everyone else into the middle.
const bend = (m) => Math.sign(m) * Math.sqrt(Math.abs(m));

function turns(...lists) {
  const seen = new Set(), out = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) {
    for (const l of lists) if (l[i] && l[i].image && !seen.has(l[i].id)) { seen.add(l[i].id); out.push(l[i]); }
  }
  return out;
}

const fits = (p, placed, s) => placed.every((o) => Math.abs(o.x - p.x) * s.w >= s.cw || Math.abs(o.y - p.y) * s.h >= s.ch);

export function plotCards(board) {
  if (!board) return null;
  const dear = board.dear || [];
  const pool = turns(board.up, board.down, dear, dear.filter((c) => Math.abs(c.pct) < STEADY * 2))
    .filter((c) => c.pence > 0 && c.pct != null);
  if (pool.length < 5) return null;
  const reach = Math.max(0.05, ...pool.map((c) => Math.abs(c.pct)));
  const lo = Math.log(Math.min(...pool.map((c) => c.pence))), hi = Math.log(Math.max(...pool.map((c) => c.pence)));
  const x = (m) => 0.5 + bend(m) / bend(reach) / 2;
  const y = (p) => (hi - Math.log(p)) / (hi - lo || 1);

  const desk = [], phone = [];
  for (const c of pool) {
    const p = { ...c, x: x(c.pct), y: y(c.pence), tilt: Math.sign(c.pct) * Math.min(12, 2 + Math.abs(c.pct) * 30) };
    if (desk.length < DESK.max && fits(p, desk, DESK)) desk.push(p); else continue;
    if (phone.length < PHONE.max && fits(p, phone, PHONE)) { phone.push(p); p.phone = true; }
  }
  // Every tick far enough from the one inside it to be read, on each screen.
  const ticks = [];
  let last = x(STEADY), lastPhone = last;
  for (const m of MOVES) {
    const at = x(m);
    if (m > reach || (at - last) * DESK.w < 88) continue;
    const small = (at - lastPhone) * PHONE.w >= 38;
    if (small) lastPhone = at;
    last = at;
    ticks.push({ pct: m, x: at, phone: small }, { pct: -m, x: 1 - at, phone: small });
  }
  return {
    points: desk, ticks, steady: [x(-STEADY), x(STEADY)],
    prices: PRICES.filter((p) => Math.log(p) > lo && Math.log(p) < hi).map((pence) => ({ pence, y: y(pence) }))
  };
}

export default { STEADY, plotCards };
