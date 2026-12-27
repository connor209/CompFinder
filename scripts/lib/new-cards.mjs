/**
 * The rules behind scripts/update-catalogue.mjs: which set a new Cardmarket
 * card is in, and which number it has. Pure, tested by check-catalogue.mjs.
 *
 * Cardmarket's product list gives an id, a name and a set id. The number, the
 * set's name and its code come from TCGplayer's copy of the same set. A card
 * is only added when both sides agree which one it is. A number we got wrong
 * would price one Mew as another, so a card we can't place is reported and
 * left out.
 */
import { rgbNumber } from "../../apps/public/lib/rgb.js";
import { nameKey } from "./card-images.mjs";
import { cardBase, matchGroup, numberOf, sealedLang, setFromSealed, setKey, variantOf } from "./post-items.mjs";
import { languageOf } from "../../apps/public/lib/resolve.js";

const DAY = 864e5;
const days = (a, b) => Math.abs(new Date(String(a).slice(0, 10)) - new Date(String(b).slice(0, 10))) / DAY;

/** "Mew ex [Memory Helix | Teleportation Burst]" → "Mew ex", as the catalogue has it. "Magnetic [M] Energy" stays. */
export const catalogueName = (raw) => String(raw || "").replace(/\s*\[[^\]]{2,}\]\s*$/, "").replace(/^Nidoran \[([MF])\]$/, (_, x) => `Nidoran ${x === "M" ? "♂" : "♀"}`).replace(/^(Professor's Research|Boss's Orders) - .+$/, "$1").trim();

/** Codes for the online game and jumbo cards. Not cards you can price by number. */
export const notACard = (name) => /\bcode card\b|\bjumbo\b|\boversized\b/i.test(name);

/** Two spellings of one name: "Pokégear 3.0" and "Pokegear 3.0", "Growing [G] Energy" and "Growing Grass Energy". */
const ENERGY = { G: "grass", R: "fire", W: "water", L: "lightning", P: "psychic", F: "fighting", D: "darkness", M: "metal", Y: "fairy", N: "dragon", C: "colorless" };
export const sameKey = (name) => nameKey(cardBase(catalogueName(name).replace(/^(Nidoran) ?(?:([♂])|♀)$/, (_, n, m) => `${n} ${m ? "M" : "F"}`).replace(/\[?\b([GRWLPFDMYNC])\b\]?(?= Energy)/, (_, l) => ENERGY[l])).replace(/^Basic (?=\w+ Energy$)/i, "")
  .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘`]/g, "'"));

const numeric = (n) => { if (rgbNumber(n)) return ["", "RGB".indexOf(rgbNumber(n)[0]), ""]; const m = /^(\D*)(\d+)(.*)$/.exec(n); return m ? [m[1], Number(m[2]), m[3]] : [n, 0, ""]; };
const byNumber = (p, q) => { const x = numeric(p.number), y = numeric(q.number); return (p.part || 0) - (q.part || 0) || x[0].localeCompare(y[0]) || x[1] - y[1] || x[2].localeCompare(y[2]); };

/**
 * Numbers for the cards of one set. `ours` is what Cardmarket has and we
 * don't, `held` what we already have from the same set, `theirs` TCGplayer's
 * list of it. Returns { found: Map(id → { number, rarity, image }), left: [{ ...card, why }] }.
 *
 * A name that is in the set once is that card. One that is there three times
 * (the ordinary card, the full art and the gold one) is settled by order:
 * Cardmarket gives out ids in number order. That only holds when both sides
 * have the same number of them, and when they fit in with the cards added
 * either side, so anything else is left alone. Promos are added in any order,
 * so for those (`ordered: false`) only a name that is there once will do.
 */
export function numberCards(ours, theirs, held = [], { ordered = true } = {}) {
  const group = (rows, key) => Map.groupBy(rows, key);
  const mine = group(ours, (c) => sameKey(c.name)), had = group(held, (c) => sameKey(c.name));
  const listed = group(theirs.filter((p) => !p.sealed && (/\d/.test(p.number || "") || rgbNumber(p.number)) && !notACard(p.name) && !/^code card/i.test(p.name)), (p) => sameKey(p.name));
  const found = new Map(), left = [];
  for (const [key, cards] of mine) {
    const all = listed.get(key) || [];
    const byNum = group(all, (p) => numberOf(p.number).key);
    const taken = new Set((had.get(key) || []).map((r) => numberOf(r.collector_number).key));
    // A pattern sold as its own product shares the plain card's number, and nothing in Cardmarket's list tells the two apart.
    const split = [...byNum.values()].some((ps) => new Set(ps.map((p) => variantOf(p.name))).size > 1);
    const free = [...byNum].filter(([n]) => !taken.has(n)).map(([, ps]) => ps.find((p) => !variantOf(p.name)) || ps[0]).sort(byNumber);
    const why = !all.length ? "not in TCGplayer's list of the set" : split && cards.length !== free.length ? "sold in patterns we can't tell apart"
      : !free.length ? "we hold every number that name has" : cards.length !== free.length ? `${cards.length} on Cardmarket, ${free.length} on TCGplayer` : !ordered && cards.length > 1 ? "several with that name" : null;
    if (why) { left.push(...cards.map((c) => ({ ...c, why }))); continue; }
    [...cards].sort((a, b) => a.id - b.id).forEach((c, i) => found.set(c.id, { number: rgbNumber(free[i].number) || free[i].number.split("/")[0].trim(), rarity: free[i].rarity, image: free[i].image, part: free[i].part, of: cards.length }));
  }
  // A card numbered by order should rise with its neighbours. One copy out of
  // place is settled by the others; two could be each other, so that name goes.
  // Cards we already hold count as neighbours too: without them, a name refused
  // one morning passes the next, once the cards that gave it away are held.
  const beside = held.flatMap((r) => {
    const p = (listed.get(sameKey(r.name)) || []).find((x) => numberOf(x.number).key === numberOf(r.collector_number).key);
    return p && r.cardmarket_id ? [{ id: r.cardmarket_id, at: { number: rgbNumber(p.number) || p.number.split("/")[0].trim(), part: p.part, of: 1 } }] : [];
  });
  const byId = [...ours.filter((c) => found.has(c.id)).map((c) => ({ ...c, at: found.get(c.id) })), ...beside].sort((a, b) => a.id - b.id), keep = rising(byId.map((c) => c.at));
  const odd = Map.groupBy(byId.filter((c, i) => c.at.of > 1 && !keep.has(i)), (c) => sameKey(c.name));
  for (const c of ours) if (found.has(c.id) && odd.get(sameKey(c.name))?.length > 1) { found.delete(c.id); left.push({ ...c, why: "added out of order, so the number isn't certain" }); }
  return { found, left };
}

/** Which places belong to the longest run of rising numbers. */
function rising(numbers) {
  const best = numbers.map(() => 1), from = numbers.map(() => -1);
  let end = numbers.length ? 0 : -1;
  for (let i = 0; i < numbers.length; i++) {
    for (let j = 0; j < i; j++) if (byNumber(numbers[j], numbers[i]) <= 0 && best[j] + 1 > best[i]) { best[i] = best[j] + 1; from[i] = j; }
    if (best[i] > best[end]) end = i;
  }
  const out = new Set();
  for (let i = end; i >= 0; i = from[i]) out.add(i);
  return out;
}

/** TCGplayer's rarity in the catalogue's words, measured over the 60,000 cards both have. null when we have no word for it. */
const RARITY = {
  common: "Common", uncommon: "Uncommon", rare: "Rare", "holo rare": "Holo Rare", "double rare": "Double Rare", "triple rare": "Triple Rare", promo: "Promo",
  "super rare": "Ultra Rare", "mega attack rare": "Ultra Rare", "hyper rare": "Secret Rare", "secret rare": "Secret Rare", "mega hyper rare": "Secret Rare", "mega ultra rare": "Secret Rare", "black white rare": "Secret Rare",
  "illustration rare": "Illustration Rare", "art rare": "Illustration Rare", "special illustration rare": "Special Illustration Rare", "special art rare": "Special Illustration Rare",
  "shiny rare": "Shiny Rare", "shiny ultra rare": "Shiny Ultra Rare", "ace rare": "ACE Rare", "ace spec rare": "ACE Rare"
};
export function rarityOf(theirs, { lang, expansion, theirs: list = [] }) {
  if (isPromoSet(expansion)) return "Promo";
  const r = String(theirs || "none").toLowerCase();
  // Only a deck has none on any card. A booster set with some missing is a gap in their list.
  if (r === "none") return lang === "ja" && list.every((p) => p.sealed || !p.rarity || /^(none|promo)$/i.test(p.rarity)) ? "Fixed" : null;
  return r === "ultra rare" ? (lang === "ja" ? "Secret Rare" : "Ultra Rare") : RARITY[r] || null;
}
export const isPromoSet = (name) => /\bpromos?\b/i.test(name || "");

/** Every card of a set and of the ones split off it, which Cardmarket adds after it. */
const productsOf = (match) => match.all.flatMap((x, part) => (x.products || []).map((p) => (rgbNumber(p.number)
  // The red, green and blue Mew: "Mew - R/RGB" there, and added to Cardmarket after everything else.
  ? { ...p, name: p.name.replace(/ - [RGB]\/RGB$/, ""), part: 99 } : { ...p, part })));

/** Our name for a set of theirs: "ME06: Delta Reign" → "Delta Reign". */
const bare = (name) => String(name).replace(/^[A-Za-z][\w+-]*:\s*/, "").replace(/^MEGA Expansion\s+/, "").trim();
/** A set sold as one box is called what the box is. */
const oneProduct = (names) => { const [first] = [...names].sort((a, b) => a.length - b.length); return first && names.every((n) => n.startsWith(first)) ? first : null; };
/** Japanese codes are written "m6a" here, with the small letter languageOf() reads them by. */
const jaCode = (code) => String(code || "").replace(/^SV(?=\d)/, "sv").replace(/^(?:SM)(?=\d)/, "sm").replace(/^[MS](?=[\dA-Z])/, (c) => c.toLowerCase());

/**
 * What a set id we hold nothing from is, or why we can't say.
 * `exp` is { id, cards: [{ id, name, added }], sealed: [names] }.
 */
export function placeNewSet(exp, groups, rows) {
  const cards = exp.cards.filter((c) => !notACard(c.name)), said = exp.sealed.map(sealedLang);
  if (!cards.length) return { why: "only code cards" };
  if (said.filter((l) => l === "other").length * 2 > said.length) return { why: "a language TCGplayer doesn't list" };
  const added = exp.cards.map((c) => c.added).sort()[0], name = setFromSealed(exp.sealed);
  const lang = said.includes("ja") ? "ja" : undefined;
  // Old Japanese sets get reprinted for China and Thailand years later, so the date has to fit as well as the cards.
  const near = groups.filter((g) => g.released && days(g.released, added) <= 150);
  const match = matchGroup({ name, lang, cards: cards.map((c) => ({ name: catalogueName(c.name) })) }, near);
  if (!match) return { why: "no TCGplayer set from that month is it" };
  const g = match.group, theirs = productsOf(match);
  const known = new Set(theirs.map((p) => sameKey(p.name)));
  const share = cards.filter((c) => known.has(sameKey(c.name))).length / cards.length;
  if (share < 0.8) return { why: `only ${Math.round(share * 100)}% of it is in ${g.name}` };
  if (/Prize Pack Series/i.test(name || g.name)) return { why: "reprints from other sets" };
  let expansion = name || oneProduct(exp.sealed) || bare(g.name);
  // The catalogue's own way of keeping the Japanese one apart from its English namesake.
  if (g.lang === "ja" && (exp.sealed.some((n) => / JP\b/.test(n)) || rows.names.get(expansion) === "English")) expansion += " JP";
  if (rows.names.has(expansion)) return { why: `we already hold another set called ${expansion}` };
  const code = g.lang === "ja" ? jaCode(g.code) : g.code;
  const want = g.lang === "ja" ? "Japanese" : "English";
  if (!code || rows.codes.has(code)) return { why: `no code of its own (${code || "none"})` };
  if (languageOf({ expansion, expansion_code: code }) !== want) return { why: `${code} wouldn't read as ${want}` };
  return { expansion, code, lang: g.lang, group: g, theirs };
}

/** A set we already hold some of: its name and code are ours, only the numbers are looked up. */
export function placeHeldSet(exp, groups) {
  const top = [...Map.groupBy(exp.held, (r) => `${r.expansion}|${r.expansion_code}`).values()].sort((a, b) => b.length - a.length)[0];
  const { expansion, expansion_code: code } = top[0];
  if (top.length < exp.held.length * 0.9) return { why: "we hold it under more than one name" };
  // Reprints and stamped copies of other sets' cards, which TCGplayer files with those sets.
  if (/: Additionals$|Prize Pack Series/i.test(expansion)) return { why: "reprints from other sets" };
  const lang = { English: "en", Japanese: "ja" }[languageOf(top[0])];
  if (!lang) return { why: "a language TCGplayer doesn't list" };
  const match = matchGroup({ name: expansion, code, lang, cards: exp.held.map((r) => ({ number: r.collector_number, name: r.name })) }, groups);
  if (!match) return { why: "no TCGplayer set matches what we hold of it" };
  // Promos are SWSH067 there and 067 here.
  const plain = isPromoSet(expansion) && exp.held.filter((r) => /^\d/.test(r.collector_number || "")).length > exp.held.length / 2;
  const theirs = productsOf(match).map((p) => (plain && p.number ? { ...p, number: p.number.replace(/^[A-Z]+(?=\d)/, "") } : p));
  return { expansion, code, lang, group: match.group, theirs };
}

/** Which of their sets are worth downloading for these: by name, or by date. */
export function worthReading(groups, exps) {
  const names = new Set(exps.flatMap((e) => [setFromSealed(e.sealed), e.held?.[0]?.expansion]).filter(Boolean).map(setKey));
  const codes = new Set(exps.map((e) => e.held?.[0]?.expansion_code?.toLowerCase()).filter(Boolean));
  const fresh = exps.filter((e) => !e.held?.length).map((e) => e.cards.map((c) => c.added).sort()[0]);
  return groups.filter((g) => names.has(setKey(g.name)) || codes.has(String(g.code).toLowerCase()) || [...names].some((n) => n && setKey(g.name).startsWith(`${n} `))
    || (g.released && fresh.some((d) => days(d, g.released) <= 150)));
}
