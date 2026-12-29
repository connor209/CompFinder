/** Pages for sets that aren't out yet: the address they keep, the day they change, and that no early price gets shown. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { slugify } from "../apps/public/lib/slug.js";
import { UPCOMING, findUpcoming, fullDate, ukDay, rowDate, upcomingMeta, upcomingSets, withUpcoming } from "../apps/public/lib/upcoming.js";

const DAY = /^\d{4}-\d{2}-\d{2}$/, at = (s) => Date.parse(s), words = [];
assert.equal(new Set(UPCOMING.map((s) => slugify(s.name))).size, UPCOMING.length, "two sets at one address");
for (const s of UPCOMING) {
  for (const k of ["released", "prerelease", "online", "read"]) assert.match(s[k], DAY, `${s.name}: ${k}`);
  assert.ok(s.prerelease <= s.released && s.read <= ukDay(), `${s.name}: dates out of order`);
  assert.ok(!/mega evolution|—|:/i.test(s.name), `${s.name}: the series is not part of the name, or the address won't match the set's`);
  assert.ok(s.sources.length >= 2 && s.sources.every(([, u]) => /^https:\/\//.test(u) && !/ebay\./.test(u)), `${s.name}: say where it was read`);
  assert.ok(s.rrp.every(([, p]) => Number.isInteger(p) && p > 0));
  // Anyone could write "around" or "expected". Leave it out instead.
  words.push(JSON.stringify(s), ...[false, true].flatMap((out) => Object.values(upcomingMeta({ ...s, out }))));
}

// Flowing Fists: the address, and the day it changes by the clock in the UK.
const early = at("2027-02-05T23:59:00Z"), day = at("2027-02-06T00:01:00Z");
assert.equal(findUpcoming("flowing-fists", early).out, false);
assert.equal(findUpcoming("flowing-fists", day).out, true);
assert.equal(findUpcoming("mega-evolution-flowing-fists", day), null);
assert.equal(findUpcoming("base-set", day), null);
assert.equal(ukDay(at("2027-07-01T23:30:00Z")), "2027-07-02", "a summer set comes out on British time");
assert.equal(fullDate("2027-02-06"), "6 February 2027");
assert.equal(rowDate("2027-02-06"), "Saturday 6 February");
assert.match(upcomingMeta(findUpcoming("flowing-fists", early)).title, /release date/);
assert.doesNotMatch(upcomingMeta(findUpcoming("flowing-fists", day)).title, /release date/);

// /sets and the sitemap: never listed by early prices, pointed to until it is ranked, then an ordinary set.
{
  const other = { slug: "151", name: "151" }, ff = { slug: "flowing-fists", name: "Flowing Fists", totalPence: 1 }, slugs = (v) => [v.sets.map((s) => s.slug), v.soon.map((s) => s.slug)];
  assert.deepEqual(slugs(withUpcoming([other, ff], early)), [["151"], ["flowing-fists"]]);
  assert.deepEqual(slugs(withUpcoming([other], day)), [["151"], ["flowing-fists"]]);
  assert.deepEqual(slugs(withUpcoming([other, ff], day)), [["151", "flowing-fists"], []]);
  assert.equal(upcomingSets(day).length, UPCOMING.length);
}

const read = (f) => readFileSync(new URL(`../apps/public/${f}`, import.meta.url), "utf8"), page = read("app/set/[slug]/Upcoming.js"), view = read("app/set/[slug]/view.js");
// Before release no ranking is even read. After it, the ranking wins, then an ordinary page, then this one.
const order = [/if \(soon && !soon\.out\) return/, /await board\(slug\)/, /if \(b\?\.ready\)/, /if \(old\?\.cards\.length\)/, /if \(soon\) return/].map((re) => view.search(re));
assert.ok(order.every((n, i) => n > 0 && (!i || n > order[i - 1])), "the set page has to take over by itself, and not before the day");
assert.ok(!/ebay\.(co\.uk|com)|ebaySearchUrl|customId|<img|CardArt|\.(png|jpe?g|webp)/i.test(page), "no eBay links and no pictures on it");
assert.ok(!/api\/price|soldcomps|supabase/i.test(page + read("lib/upcoming.js")), "it must not be able to spend a lookup");
assert.match(readFileSync(new URL("build-set-boards.mjs", import.meta.url), "utf8"), /b\.ready && findUpcoming\(b\.slug\)\?\.out !== false/, "a pre-order price must not give a card a page for Google");
assert.match(read("app/sitemap.js"), /withUpcoming/);
assert.match(read("app/sets/page.js"), /soon\.map/);
assert.ok(!/dearest|\bchase\b|expected|rumou?r|might be|around £|—|–/i.test([...words, page.replace(/\/\*[\s\S]*?\*\//g, "")].join("\n")), "plain words, and only what is confirmed");
{
  const { preorders } = await import("../apps/public/lib/upcoming.js"), { priceCard } = await import("../apps/public/lib/price.js");
  const sale = (endedAt, pence = 1000) => ({ title: "Mega Lucario Z ex 150/110 Flowing Fists", itemPricePence: pence, postagePence: 0, endedAt, itemLocation: "London, United Kingdom", soldCurrency: "GBP" });
  const s = [sale("2027-01-10T12:00:00Z", 9000), sale("2027-01-22T23:30:00Z", 9000), sale("2027-01-23T10:00:00Z"), sale("2027-02-10T10:00:00Z"), sale(null)];
  assert.equal(preorders(s, "Flowing Fists").length, 2, "sold before the prerelease"); assert.equal(preorders(s, "Surging Sparks").length, 0); assert.equal(preorders(s, null).length, 0);
  const r = priceCard({ name: "Mega Lucario Z ex", number: "150", set: "Flowing Fists", q: "Mega Lucario Z ex 150 Flowing Fists" }, s);
  assert.equal(r.excludedComps.filter((c) => c.exclusionReason === "preorder").length, 2, "each is left out, with why"); assert.equal(r.used + r.excluded, s.length);
}
console.log("upcoming sets: confirmed facts at the address the set keeps, no price before it's out, and the ranking takes over by itself.");
