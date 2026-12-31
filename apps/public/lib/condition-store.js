/** Reads behind card-condition.js and offers.js (migrations 069 and 070). Server only, and nothing here spends a lookup. */

const COLUMNS = ["card_id,q,looked_at", ...["nm", "lp", "mp", "hp"].map((k) => `${k}_pence,${k}_used,${k}_last`)].join();

/** Kept rows by the search their page is priced from: the same words as queryForCard(). Empty when it can't be read. */
export async function keptConditions(db, queries) {
  const out = new Map(), list = [...new Set(queries)];
  try {
    for (let i = 0; i < list.length; i += 100) {
      const { data, error } = await db.from("condition_prices").select(COLUMNS).in("q", list.slice(i, i + 100)).order("looked_at");
      if (error) throw new Error(error.message);
      for (const r of data || []) out.set(r.q, r);
    }
  } catch (err) { console.error("condition prices:", err?.message); }
  return out;
}

/** What was paid for any of these sales we have found out. */
export async function offersFor(db, comps) {
  const ids = [...new Set((comps || []).map((c) => String(c._source?.itemId ?? "")).filter((id) => /^\d+$/.test(id)))], out = [];
  try {
    for (let i = 0; i < ids.length; i += 150) {
      const { data, error } = await db.from("offer_prices").select("item_id,sold_on,asked_pence,pence").in("item_id", ids.slice(i, i + 150));
      if (error) throw new Error(error.message);
      out.push(...(data || []));
    }
  } catch (err) { console.error("offer prices:", err?.message); }
  return out;
}

export default { keptConditions, offersFor };
