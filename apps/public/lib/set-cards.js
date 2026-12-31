/**
 * Every card in a set, one line a card. Pure, so the page and the check agree.
 *
 * Cardmarket lists one card several times: the ordinary one, a stamped promo,
 * a jumbo, a code card out of the packet. All but the code card share a page
 * here (lib/card-query.js), so they are one line, and it is the ordinary one's.
 */
import { cardFromRow, queryForCard } from "./card-query.js";

const NOT_A_CARD = /code card|oversized/i, SPECIAL = /promo|fixed/i;

/** Plain numbers first, then TG01 and the like together, then cards with no number. */
export function byNumber(a, b) {
  const key = (c) => { const m = /^\s*([A-Za-z!?]*)\s*[-/]?\s*(\d*)(.*)$/.exec(c.number || ""); return [c.number ? 0 : 1, m?.[1] || "", Number(m?.[2] || 0), m?.[3] || ""]; };
  const x = key(a), y = key(b);
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return a.name.localeCompare(b.name, "en");
}

/** `rows` are card_catalog rows of one set. Returns { id, ids, q, name, number, rarity, image } in number order. */
export function cardsOfSet(rows) {
  const by = new Map();
  for (const r of [...rows].sort((a, b) => SPECIAL.test(a.rarity || "") - SPECIAL.test(b.rarity || "") || a.cardmarket_id - b.cardmarket_id)) {
    if (NOT_A_CARD.test(`${r.rarity || ""} ${r.name}`)) continue;
    const c = cardFromRow(r), q = queryForCard(c), had = by.get(q);
    if (!had) by.set(q, { id: Number(c.id), ids: [Number(c.id)], q, name: c.name, number: c.number, rarity: c.rarity, image: c.image });
    else { had.ids.push(Number(c.id)); had.image ||= c.image; }
  }
  return [...by.values()].sort(byNumber);
}

/** The sealed product people ask about: the full booster box, or failing that an Elite Trainer Box. Never a half box or a shop's own. */
export function headlineBox(sealed) {
  for (const [type, label] of [["booster-box", "Booster box"], ["elite-trainer-box", "Elite Trainer Box"]]) {
    const all = sealed.filter((s) => s.sealedType === type && s.pence > 0 && !/\(|pok[eé]mon center|1st edition|half|case/i.test(s.name));
    if (all.length === 1) return { ...all[0], label };
  }
  return null;
}

/** Each rarity in the set and how many, most common first. */
export function raritiesOf(cards) {
  const n = new Map();
  for (const c of cards) if (c.rarity) n.set(c.rarity, (n.get(c.rarity) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "en"));
}

/** The one figure a card is shown and ordered by, and what kind it is. UK sold prices come first; nothing else is ever called one. */
export function figureOf(card) {
  const plain = card.versions.find((v) => v.printing === "plain");
  if (plain?.pence > 0) return { kind: "sold", pence: plain.pence, used: plain.used };
  if (plain?.low > 0) return { kind: "range", pence: Math.round((plain.low + plain.high) / 2), low: plain.low, high: plain.high };
  // Nobody here can buy one card for 4p, so under a pound the pence would only mislead.
  if (card.guide > 0 && card.guide < 100) return { kind: "under", pence: card.guide };
  return card.guide > 0 ? { kind: "guide", pence: card.guide } : { kind: "none", pence: 0 };
}
