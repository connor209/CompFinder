/**
 * Looking a list of cards up on eBay, one at a time. The data source fails on
 * the odd card, so one failure is tried again, then passed over: a list of
 * fifteen used to stop dead at the first. Three cards in a row is the source
 * being down or the month used up, and the rest would only fail too.
 */
const IN_A_ROW = 3;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** { got: [{ x, look }], failed: [x], error, stopped, gaveUp } */
export async function lookAll(list, look, { onStep = () => {}, onGot = () => {}, stopped = () => false, wait = pause } = {}) {
  const got = [], failed = [];
  let row = 0, error = "", n = 0;
  for (const x of list) {
    if (stopped()) return { got, failed, error, stopped: true, gaveUp: false };
    onStep(++n, x);
    let r = null;
    for (let go = 0; go < 2 && !r; go++) {
      if (go) { await wait(3000); if (stopped()) return { got, failed, error, stopped: true, gaveUp: false }; }
      try { r = await look(x); } catch (err) { error = err.message; }
    }
    if (r) { row = 0; got.push({ x, look: r }); onGot(x, r); continue; }
    failed.push(x);
    if (++row >= IN_A_ROW) return { got, failed, error, stopped: false, gaveUp: true };
  }
  return { got, failed, error, stopped: false, gaveUp: false };
}

const at = (x, basis) => (basis === "guide" ? x.pence : x[basis]) || 0;
const falling = (items, basis) => items.every((x, i) => !i || at(items[i - 1], basis) >= at(x, basis));

/** Is this list dearest first, by the guide or by the prices it shows? */
export const dearestFirst = (items, basis) => items.length > 1 && [basis, "guide"].some((b) => items.some((x) => at(x, b)) && falling(items, b));

/** Dearest first by one kind of price, the cards without one last. */
export const byPrice = (items, basis) => [...items].sort((a, b) => at(b, basis) - at(a, basis));

export const namesOf = (list) => list.map((x) => `${x.name} ${x.number || ""}`.trim()).join(", ");
