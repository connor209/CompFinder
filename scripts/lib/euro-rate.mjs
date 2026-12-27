/**
 * Today's pounds per euro for the nightly figures, off the European Central
 * Bank, and stored in fx_rates so the site shows prices at the same rate.
 *
 * The app's nightly price job is meant to store it, but on 2026-12-27 the
 * table had never been filled and everything was converted at a guess. So the
 * job that uses the rate now fetches it too. A stored rate is only read when
 * the bank can't be reached, and the guess is last and says so.
 */
import { ECB_URL, FALLBACK_EUR_GBP, parseEcb } from "../../apps/app/lib/fx.js";

export async function euroRate({ call, upsert }, { dry = false, fetchImpl = fetch } = {}) {
  const warn = (m) => console.log(`::warning::${m}`);
  let got = null;
  try {
    const res = await fetchImpl(ECB_URL, { signal: AbortSignal.timeout(15000) });
    if (res.ok) got = parseEcb(await res.text());
  } catch { /* the stored one, below */ }
  if (got) {
    if (!dry) {
      try {
        await upsert("fx_rates", [{ pair: "EURGBP", rate: got.rate, as_of: got.asOf || new Date().toISOString().slice(0, 10), source: "ecb", updated_at: new Date().toISOString() }], "pair");
      } catch (err) { warn(`Couldn't store the euro rate, so the site will use another one: ${err.message}`); }
    }
    return got.rate;
  }
  try {
    const [row] = await call("fx_rates?pair=eq.EURGBP&select=rate,as_of");
    if (Number(row?.rate) > 0) { warn(`The European Central Bank couldn't be reached, so the rate from ${row.as_of} was used.`); return Number(row.rate); }
  } catch (err) { warn(`Couldn't read the stored euro rate: ${err.message}`); }
  warn(`No euro rate to be had, so £${FALLBACK_EUR_GBP} to the euro was used.`);
  return FALLBACK_EUR_GBP;
}
