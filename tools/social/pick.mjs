/**
 * Which cards go in today's posts, and why any post is held. No network and no
 * clock: everything comes in, so a day can be worked out again and checked.
 *
 * Prices are UK sellers' counted sales only, medians of real sales. A card with
 * a reason against it is never quietly dropped from a Top 5 it might belong in.
 */
import { CONFIG } from "./config.mjs";
import { CAPTIONS } from "./words.mjs";

const DAY = 86400000;
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const median = (xs) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
const at = (xs, f) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) * f)];
/** How far apart the middle of a card's sales is. A card pooled with another printing is the usual cause of a big one. */
export const spread = (xs) => (xs.length ? at(xs, 0.8) / at(xs, 0.2) : 0);

/** The date in London, and the moment it is `time` there on `day`. */
export const londonDay = (now) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export function londonTime(day, time) {
  const guess = Date.parse(`${day}T${time}:00Z`);
  const shown = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(guess);
  return shown === time ? guess : guess - 3600000;
}

const digits = (s) => String(s ?? "").replace(/\D+/g, "").replace(/^0+/, "");
/** Is this the picture of this card? TCGdex addresses end in the card's number, so there it can be checked. */
export function pictureOk({ image, number }) {
  if (!image) return false;
  const m = /assets\.tcgdex\.net\/.+\/([^/]+)\/(?:low|high)\.\w+$/.exec(image);
  return !m || !digits(number) || digits(m[1]) === digits(String(number).split("/")[0]);
}

/**
 * One card with everything a post says about it. `asOf` is the last whole day.
 * `why` is what is wrong with it, or null; `ceiling` is the most it could
 * plausibly be worth, for asking whether it belonged in a list it is not in.
 */
export function facts(item, look, sales, asOf, { noPicture = new Set(), config: C = CONFIG } = {}) {
  const uk = sales.filter((s) => s.uk && s.pence > 0 && s.sold_on <= asOf).sort((a, b) => (a.sold_on < b.sold_on ? -1 : a.sold_on > b.sold_on ? 1 : a.pence - b.pence));
  const between = (from, to) => uk.filter((s) => s.sold_on > addDays(asOf, -from) && s.sold_on <= addDays(asOf, -to));
  const month = between(30, 0), pence = month.map((s) => s.pence), before = between(37, 7).map((s) => s.pence), now = median(pence), was = median(before);
  const lastDay = month.at(-1)?.sold_on, tied = month.filter((s) => s.sold_on === lastDay).length > 1;
  const c = {
    id: item.id, q: item.q, name: item.name, set: item.set_name, setSlug: item.set_slug, number: item.number, rarity: item.rarity, image: item.image, guidePence: item.pence ?? null,
    medianPence: now, loPence: pence.length ? Math.min(...pence) : null, hiPence: pence.length ? Math.max(...pence) : null, sales: month.length,
    // eBay's answer gives the day and not the time, so two sales on the last day have no "last".
    lastPence: tied || !month.length ? null : month.at(-1).pence, lastDate: lastDay || null, strip: month.map((s) => ({ pence: s.pence, on: s.sold_on })),
    thisWeek: between(7, 0).map((s) => s.pence), weekBefore: between(14, 7).map((s) => s.pence), lookedAt: look?.looked_at || null
  };
  c.why = !look?.looked_at ? "not looked up yet"
    : month.length < C.minSales ? `only ${month.length} UK sale${month.length === 1 ? "" : "s"} in 30 days`
      : spread(pence) > C.maxSpread ? `its sales are too far apart to trust (£${(at(pence, 0.2) / 100).toFixed(2)} to £${(at(pence, 0.8) / 100).toFixed(2)})`
        : before.length >= C.minSales && Math.abs(now / was - 1) > C.maxSwing && month.length < C.minSales * 2 ? `it moved ${Math.round((now / was - 1) * 100)}% in a week on ${month.length} sales`
          : !pictureOk(item) || noPicture.has(item.id) ? "no picture that is certainly this card" : null;
  const seen = uk.map((s) => s.pence);
  c.ceiling = Math.max(month.length >= C.minSales ? at(pence, 0.8) : seen.length ? Math.max(...seen) : 0, month.length >= C.minSales ? 0 : item.pence || 0);
  return c;
}

/**
 * A saved day cut down to one post, to draw that one again. The card, figures
 * and caption stay as saved: only each sale's day is read afresh, and if the
 * sales aren't the ones it was made from any more, it says so instead.
 */
export function redraw(saved, slot, sales) {
  const c = saved?.[slot];
  if (!["comp", "quiz", "guess"].includes(slot) || !c || !saved.captions?.[slot]) return { why: `there is no saved ${slot} for that day` };
  const { strip } = facts(c, null, sales.filter((s) => s.card_id === c.id), saved.asOf);
  if (strip.map((s) => s.pence).join() !== c.strip.map((s) => s.pence).join()) return { why: `${c.name}'s sales have changed since it was picked` };
  return { day: { day: saved.day, asOf: saved.asOf, comp: null, top: null, moves: null, grades: null, budget: null, pair: null, guess: null, quiz: null, answer: null, [slot]: { ...c, strip }, held: {}, passedOver: [], captions: { [slot]: saved.captions[slot] } } };
}

/** Why a card's price is too old for a post going out at `when` (ms), or null. */
const stale = (c, when, C) => (!c.lookedAt || when - Date.parse(c.lookedAt) > C.staleHours * 3600000 ? `price is over ${C.staleHours} hours old when it goes out` : null);

/** The sets a Top 5 could be about on `day`, in the order they should be tried. `history` is saved days, any order. */
export function rotation(items, history, day, C = CONFIG) {
  const sets = new Map();
  for (const x of items) {
    if (!x.set_slug || !x.released || x.released > day) continue;
    const s = sets.get(x.set_slug) || { slug: x.set_slug, name: x.set_name, released: x.released, cards: 0 };
    s.cards++; sets.set(x.set_slug, s);
  }
  const used = new Map();
  for (const h of history) if (h.day < day && h.payload?.top?.setSlug) used.set(h.payload.top.setSlug, [used.get(h.payload.top.setSlug) || "", h.day].sort().at(-1));
  const big = [...sets.values()].filter((s) => s.cards >= C.minSetCards && !(used.get(s.slug) > addDays(day, -C.noRepeatDays)));
  const longest = (a, b) => ((used.get(a.slug) || "") < (used.get(b.slug) || "") ? -1 : (used.get(a.slug) || "") > (used.get(b.slug) || "") ? 1 : a.released < b.released ? 1 : a.released > b.released ? -1 : a.slug < b.slug ? -1 : 1);
  const since = `${Number(day.slice(0, 4)) - C.years}${day.slice(4)}`;
  let modern = big.filter((s) => s.released >= since && !C.skipSets.test(s.name)).sort(longest);
  // No earlier day to go by: turn the list by the date, so it still changes daily.
  if (!history.some((h) => h.day < day) && modern.length) { const by = Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY) % modern.length; modern = [...modern.slice(by), ...modern.slice(0, by)]; }
  if (new Date(`${day}T12:00:00Z`).getUTCDay() !== C.vintageOn) return modern;
  // A different one each week, or the same one that can't be priced would be tried every Sunday.
  const old = big.filter((s) => C.vintage.includes(s.slug)).sort(longest), turn = old.length ? Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY / 7) % old.length : 0;
  return [...old.slice(turn), ...old.slice(0, turn), ...modern];
}

/** Cardmarket lists some cards twice, and both are priced from the same sales. One place each. */
const once = (cards) => [...new Map(cards.map((c) => [c.q, c]).reverse()).values()].reverse();
/** A set's most expensive cards: the only ones a Top 5 could need. */
export const chase = (items, slug, C = CONFIG) => items.filter((x) => x.set_slug === slug && x.q).sort((a, b) => b.pence - a.pence || a.id - b.id).slice(0, C.cardsPerSet);
/** What to look up tonight, first set first, so a run cut short still has a set. Anything still fresh at the end of the day is left alone. */
export function tonight(items, history, state, day, now, C = CONFIG) {
  const until = londonTime(day, C.at.video), [first, ...rest] = rotation(items, history, day, C);
  // Never two vintage sets: they are the likeliest to be held, so what stands by is a modern one.
  const sets = first ? [first, ...rest.filter((s) => !C.vintage.includes(s.slug)).slice(0, C.setsPerNight - 1)] : [];
  const old = (x) => { const t = state.get(x.id)?.looked_at; return !t || until - Date.parse(t) > C.staleHours * 3600000 - 3600000; };
  return { sets, today: now > until ? [] : sets.flatMap((s) => chase(items, s.slug, C).filter(old)) };
}

/** The Top 5 of one set, or why there isn't one. */
export function topFive(set, cards, when, C) {
  const all = cards.map((c) => ({ ...c, why: c.why || stale(c, when, C) }));
  const good = once(all.filter((c) => !c.why).sort((a, b) => b.medianPence - a.medianPence || b.sales - a.sales || a.id - b.id));
  if (good.length < 5) return { why: `${set.name}: only ${good.length} of its cards have a price we can stand behind` };
  const fifth = good[4].medianPence, could = all.filter((c) => c.why && c.ceiling >= fifth).sort((a, b) => b.ceiling - a.ceiling);
  if (could.length) return { why: `${set.name}: ${could[0].name} ${could[0].number} might belong in it, but ${could[0].why}${could.length > 1 ? ` (and ${could.length - 1} more like it)` : ""}` };
  return { top: { set: set.name, setSlug: set.slug, cards: good.slice(0, 5) } };
}

/**
 * Three prices, lowest first, and which one is right. The place and the gaps
 * turn with `seed`, so neither gives it away, and all three end in the same
 * pence for the same reason.
 */
export function choices(pence, seed, C = CONFIG) {
  const right = seed % 3, step = C.guessSteps[Math.floor(seed / 3) % C.guessSteps.length];
  return { right, options: [0, 1, 2].map((i) => (i === right ? pence : Math.floor((pence * step ** (i - right)) / 100) * 100 + (pence % 100))) };
}

/* -- 13:30, when it isn't Movers. Each takes cards best known first and answers { post } or { why }. */
/** One card raw, in a PSA 9 and in a PSA 10. Each grade is judged like a raw price: enough UK sales, close enough together. */
export function rawOrGraded(cards, slabs, asOf, C = CONFIG) {
  const from = addDays(asOf, -C.gradedDays), by = Map.groupBy(slabs.filter((s) => s.uk && s.company === "PSA" && s.printing === "plain" && !s.special && !s.first && s.pence > 0 && s.sold_on > from && s.sold_on <= asOf), (s) => `${s.card_id} ${Number(s.grade)}`);
  for (const c of cards) {
    if (c.medianPence < C.gradesMinPence) continue;
    const [nine, ten] = [9, 10].map((g) => { const p = (by.get(`${c.id} ${g}`) || []).map((s) => s.pence); return p.length >= C.minGraded && spread(p) <= C.maxSpread ? { pence: median(p), sales: p.length } : null; });
    // A better copy that sells for less means something is in with the wrong one.
    if (nine && ten && c.medianPence < nine.pence && nine.pence < ten.pence) return { post: { ...c, nine, ten, asOf } };
  }
  return { why: `no freshly priced card has ${C.minGraded} steady UK sales in both a PSA 9 and a PSA 10` };
}
/** Cards that come to just under an amount, the best known that do. No two from one set or of one name. */
export function whatItBuys(cards, budgetPence, asOf, C = CONFIG) {
  const pool = cards.filter((c) => c.sales >= C.budgetMinSales && c.medianPence >= budgetPence * C.budgetLeast && c.medianPence < budgetPence).slice(0, 40);
  let best = null;
  const go = (from, got, total, sales) => {
    if (got.length === C.budgetCards) { if (total >= budgetPence * C.budgetFill && (!best || sales > best.sales)) best = { cards: got, total, sales }; return; }
    for (let i = from; i < pool.length; i++) {
      const c = pool[i];
      if (total + c.medianPence <= budgetPence && !got.some((g) => g.setSlug === c.setSlug || g.name === c.name)) go(i + 1, [...got, c], total + c.medianPence, sales + c.sales);
    }
  };
  go(0, [], 0, 0);
  return best ? { post: { budgetPence, totalPence: best.total, cards: [...best.cards].sort((a, b) => b.medianPence - a.medianPence || a.id - b.id), asOf } }
    : { why: `no ${C.budgetCards} freshly priced cards come to just under £${budgetPence / 100}` };
}
/** Two cards that sell for the same money, near enough. */
export function thisOrThat(cards, asOf, C = CONFIG) {
  const pool = cards.filter((c) => c.sales >= C.pairMinSales && c.medianPence >= C.pairMinPence);
  let best = null;
  pool.forEach((a, i) => pool.slice(i + 1).forEach((b) => {
    const sales = Math.min(a.sales, b.sales);
    if (a.setSlug !== b.setSlug && a.name !== b.name && Math.abs(a.medianPence - b.medianPence) <= Math.min(a.medianPence, b.medianPence) * C.pairGap && (!best || sales > best.sales)) best = { cards: [a, b], sales };
  }));
  return best ? { post: { cards: best.cards, asOf } } : { why: `no two freshly priced cards sell for within ${C.pairGap * 100}% of each other` };
}

/**
 * The day. `items`, `looks` and `sales` are post_items, sold_cards and
 * sold_sales rows, `slabs` slab_sales; `history` is social_days. Each slot is filled, or null with
 * its reason in `held`.
 */
export function pickDay({ day, items, looks, sales, slabs = [], history = [], asked = true, noPicture, config: C = CONFIG }) {
  const asOf = addDays(day, -1), look = new Map(looks.map((l) => [l.id, l])), bought = Map.groupBy(sales, (s) => s.card_id), held = {}, tried = [];
  const past = history.filter((h) => h.day < day).sort((a, b) => (a.day < b.day ? 1 : -1)), when = Object.fromEntries(Object.entries(C.at).map(([k, t]) => [k, londonTime(day, t)]));
  const made = new Map(), get = (x) => { if (!made.has(x.id)) made.set(x.id, facts(x, look.get(x.id), bought.get(x.id) || [], asOf, { noPicture, config: C })); return made.get(x.id); };

  let top = null;
  for (const set of rotation(items, history, day, C)) {
    const mine = chase(items, set.slug, C);
    // A set nobody looked up last night isn't a set that was turned down.
    if (mine.filter((x) => !stale(get(x), when.video, C)).length < 5) continue;
    const r = topFive(set, mine.map(get), when.video, C);
    if (r.top) { top = { ...r.top, asOf }; break; }
    tried.push(r.why);
  }
  if (!top) held.top = tried.length ? tried.join(". ") : "no set was looked up in time";

  const ready = (slot) => items.filter((x) => look.has(x.id)).map(get).filter((c) => !c.why && !stale(c, when[slot], C));
  const recent = (slot, days) => new Set(past.filter((h) => h.day >= addDays(day, -days)).map((h) => h.payload?.[slot]?.q));
  const pair = (c) => ({ ...c, wasPence: median(c.weekBefore), nowPence: median(c.thisWeek) });
  const moved = once(ready("movers").filter((c) => c.thisWeek.length >= C.moverSales && c.weekBefore.length >= C.moverSales && spread(c.thisWeek) <= C.maxSpread && spread(c.weekBefore) <= C.maxSpread)
    .map(pair).map((c) => ({ ...c, pct: c.nowPence / c.wasPence - 1 })).filter((c) => Math.min(c.wasPence, c.nowPence) >= C.minMoverPence && Math.abs(c.pct) >= C.minMove
      && (Math.abs(c.pct) <= C.maxSwing || Math.min(c.thisWeek.length, c.weekBefore.length) >= C.minSales * 2)).sort((a, b) => b.pct - a.pct || a.id - b.id));
  const up = moved.filter((c) => c.pct > 0).slice(0, C.movers), down = moved.filter((c) => c.pct < 0).reverse().slice(0, C.movers);
  // Any other day it isn't held, it just isn't a post.
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay(), planned = C.midday[weekday], moversDay = planned === "movers";
  const moves = moversDay && up.length === C.movers && down.length === C.movers ? { up, down, asOf } : null;
  if (moversDay && !moves) held.movers = `only ${up.length} up and ${down.length} down by ${C.minMove * 100}% or more with ${C.moverSales} sales in both weeks`;

  const inTop = new Set(top?.cards.map((c) => c.id)), latest = (c) => c.lastPence && c.lastDate >= addDays(asOf, -C.lastWithinDays + 1)
    // The median shrugs off one wrong sale. A post whose headline IS one sale, over a chart of the rest, doesn't.
    && c.hiPence <= c.medianPence * C.oddOnes && c.loPence >= c.medianPence / C.oddOnes;
  const restedCards = new Set([...recent("comp", C.cardRestDays), ...recent("quiz", C.cardRestDays), ...recent("guess", C.cardRestDays)]), restedSets = new Set(past.filter((h) => h.day >= addDays(day, -C.setRestDays)).map((h) => h.payload?.comp?.setSlug));
  const comp = ready("comp").filter((c) => latest(c) && !inTop.has(c.id) && !restedCards.has(c.q) && c.medianPence >= C.compMinPence && c.sales >= C.compMinSales && c.setSlug !== top?.setSlug && !restedSets.has(c.setSlug))
    .sort((a, b) => b.medianPence - a.medianPence || a.id - b.id)[0] || null;
  if (!comp) held.comp = `no freshly priced card has ${C.compMinSales} steady UK sales and one clear last sale in the past ${C.lastWithinDays} days`;

  const quiz = ready("quiz").filter((c) => latest(c) && !inTop.has(c.id) && c.q !== comp?.q && !restedCards.has(c.q) && c.medianPence >= C.quizMinPence && c.sales > C.minSales)
    .map((c) => { const rest = c.strip.slice(0, -1).map((s) => s.pence); return { ...c, linePence: median(rest), lineSales: rest.length }; })
    .filter((c) => { const gap = Math.abs(c.lastPence / c.linePence - 1); return gap >= C.quizGap[0] && gap <= C.quizGap[1]; })
    .sort((a, b) => b.sales - a.sales || a.id - b.id)[0] || null;
  if (!quiz) held.quiz = "no freshly priced card's last sale was clearly above or below the ones before it";

  // The card most money changed hands for, so it is one people know. Every wrong price is one nobody paid.
  const turn = Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY);
  const guess = ready("guess").filter((c) => !inTop.has(c.id) && c.q !== comp?.q && c.q !== quiz?.q && !restedCards.has(c.q) && c.medianPence >= C.guessMinPence && c.sales >= C.guessMinSales
    && c.hiPence <= c.medianPence * C.guessRange && c.loPence >= c.medianPence / C.guessRange)
    .map((c) => ({ ...c, ...choices(c.medianPence, turn + c.id, C) })).filter((c) => c.options.every((p, i) => i === c.right || p < c.loPence || p > c.hiPence))
    .sort((a, b) => b.medianPence * b.sales - a.medianPence * a.sales || a.id - b.id)[0] || null;
  if (!guess) held.guess = `no freshly priced card has ${C.guessMinSales} UK sales close enough together for one clear answer`;

  // 13:30. If the day's own can't be made it is held, saying why, and another takes the time.
  const shown = past.filter((h) => h.day >= addDays(day, -C.middayRestDays)).flatMap((h) => [h.payload?.grades, ...(h.payload?.budget?.cards || []), ...(h.payload?.pair?.cards || [])]).map((c) => c?.q);
  const taken = new Set([...shown, comp?.q, quiz?.q, guess?.q, ...(top?.cards || []).map((c) => c.q)]);
  const free = once(ready(planned).filter((c) => !taken.has(c.q)).sort((a, b) => b.sales - a.sales || a.id - b.id));
  const week = Math.floor((turn + 3) / 7), midday = { grades: null, budget: null, pair: null }; // weeks turn over on a Monday
  const makers = { grades: () => rawOrGraded(free, slabs, asOf, C), budget: () => whatItBuys(free, C.budgets[weekday]?.[week % C.budgets[weekday].length] || C.budgets[2][0], asOf, C), pair: () => thisOrThat(free, asOf, C) };
  for (const kind of moves ? [] : [planned, ...Object.keys(makers).filter((k) => k !== planned)]) {
    if (!makers[kind]) continue;
    const r = makers[kind]();
    if (r.post) { midday[kind] = r.post; break; }
    if (kind === planned) held[kind] = r.why;
  }

  // Yesterday's question, answered with the figures it was asked with. Only if it was yesterday's.
  const question = past[0]?.day === addDays(day, -1) ? past[0].payload?.quiz || null : null, answer = asked ? question : null;
  if (!answer) held.answer = question ? "yesterday's question wasn't posted" : "there was no question yesterday";
  const slots = { comp, top, moves, ...midday, guess, quiz, answer };
  return { day, asOf, ...slots, held, passedOver: top ? tried : [], captions: Object.fromEntries(Object.entries({ comp, top, movers: moves, ...midday, guess, quiz, answer }).filter(([, v]) => v).map(([k, v]) => [k, CAPTIONS[k](v)])) };
}
