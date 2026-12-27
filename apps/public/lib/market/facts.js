/**
 * Artist, release date and era for a catalogue card. Data: data/tcg-facts.json,
 * built by scripts/build-tcg-facts.mjs. Server-side only — it is 700KB.
 *
 * A card is found by its Cardmarket id, then by the TCGdex id inside its image
 * URL (the catalogue's art was matched on set + number, so that id is already
 * checked), then by set name, which gives an era and no artist. Nothing found
 * means nothing claimed: no artist, no era, and it is on no era's board.
 *
 * ERAS ARE CUT BY RELEASE DATE and nothing else, so the page can say exactly
 * where the line is:
 *   vintage   before July 2003     Wizards of the Coast, Base Set to Skyridge
 *   mid-era   to January 2017      EX Ruby & Sapphire to XY Evolutions
 *   modern    February 2017 on     Sun & Moon onwards
 */
import { slugify } from "../slug.js";

export const LANES = {
  vintage: { key: "vintage", label: "Vintage", span: "1999–2003", blurb: "Wizards of the Coast: Base Set to Skyridge" },
  "mid-era": { key: "mid-era", label: "Mid-era", span: "2003–2016", blurb: "EX Ruby & Sapphire to XY Evolutions" },
  modern: { key: "modern", label: "Modern", span: "2017–now", blurb: "Sun & Moon onwards" }
};

export function laneForDate(date) {
  if (!date) return null;
  if (date < "2003-07-01") return "vintage";
  if (date < "2017-02-01") return "mid-era";
  return "modern";
}

const plain = (s) => slugify(s).replace(/^ex-/, "");

export function makeFacts(data) {
  const artistOf = new Map();
  for (const [name, ids] of Object.entries(data.artists || {})) for (const id of ids) artistOf.set(id, name);
  const setByName = new Map();
  for (const [name, date] of Object.values(data.sets || {})) if (!setByName.has(plain(name))) setByName.set(plain(name), date);

  return function factsFor(row) {
    const fromImage = /assets\.tcgdex\.net\/en\/[^/]+\/([^/]+)\/([^/]+)\//.exec(row.image_small || "");
    const id = data.cm?.[row.cardmarket_id] || (fromImage ? `${fromImage[1]}-${fromImage[2]}` : null);
    const setId = id ? id.slice(0, id.lastIndexOf("-")) : null;
    const date = data.sets?.[setId]?.[1] || setByName.get(plain(row.expansion)) || null;
    return { artist: (id && artistOf.get(id)) || null, released: date, lane: laneForDate(date) };
  };
}

export default { LANES, laneForDate, makeFacts };
