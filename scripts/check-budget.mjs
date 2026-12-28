/** Who gets the month's price lookups: visitors first, our own jobs with what's left. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HELD_A_DAY, KEPT_DAYS, UNKNOWN_DAY, atMost, dayStart, daysLeft, ours, readUsage, visitorDay, visitorMode } from "../apps/public/lib/budget.js";
import { MAX_SERVER_PRICE_AGE_DAYS } from "../apps/public/lib/card-page.js";
import { DAILY_LIMIT } from "../apps/public/lib/studio/builds.js";

const now = Date.parse("2026-12-28T12:00:00Z"), at = (left, days = 30) => ({ limit: 10000, left, resetAt: new Date(now + days * 86400000).toISOString() });

// SoldComps' own answer. Anything else is "we don't know", never nought and never plenty.
const said = { usage: { limit: 10000, used: 4000, remaining: 6000, reset_at: "2027-01-14T10:00:00.000Z" }, credits: { balance: 50 } };
assert.deepEqual(readUsage(said), { limit: 10000, left: 6050, resetAt: "2027-01-14T10:00:00.000Z" });
for (const bad of [null, {}, { usage: { limit: 10000, remaining: null, reset_at: said.usage.reset_at } }, { usage: { limit: 10000, remaining: 5 } }, { usage: { ...said.usage, remaining: "6000" } }]) assert.equal(readUsage(bad), null);
assert.equal(daysLeft(at(1, -1), now), 1, "a month that has just ended isn't divided by nought");

// Our jobs: what's left after the visitors' share, over the days there are.
assert.equal(ours(null, DAILY_LIMIT, now), DAILY_LIMIT, "not knowing changes nothing");
assert.equal(ours(at(10000), DAILY_LIMIT, now), 233);
assert.equal(ours(at(6000, 15), DAILY_LIMIT, now), DAILY_LIMIT, "what visitors didn't use comes back to us");
assert.equal(ours(at(HELD_A_DAY * 10, 10), DAILY_LIMIT, now), 0); assert.equal(ours(at(0), DAILY_LIMIT, now), 0);
assert.equal(atMost(at(1000), 4000), 900); assert.equal(atMost(at(50), 40), 0); assert.equal(atMost(null, 40), 40);
// A whole month with no visitors, then one where they use all of theirs: neither runs dry.
for (const visits of [0, HELD_A_DAY]) {
  let left = 10000, spent = 0;
  for (let d = 30; d > 0; d--) { const mine = ours(at(left, d), DAILY_LIMIT, now); spent += mine; left -= mine + visits; assert.ok(left >= 0, `${visits} a day runs out ${d} days early`); }
  assert.ok(spent > (visits ? 6900 : 7600), `${visits} a day leaves our jobs ${spent}`);
}

// Visitors: a busy day can take a quarter of what's left, so one post can't take the month.
assert.equal(visitorDay(at(4000), 0, now), 1000); assert.equal(visitorDay(at(3000), 1000, now), 1000, "the share doesn't shrink as it's used");
assert.equal(visitorDay(at(400, 1), 0, now), 400, "nothing is saved for a month that ends today");
assert.deepEqual([500, 501, 1000, 1001].map((t) => visitorMode(at(4000 - t), t, now)), ["open", "tight", "tight", "full"]);
assert.equal(visitorMode(at(0), 0, now), "full"); assert.equal(visitorMode(null, UNKNOWN_DAY + 1, now), "full"); assert.equal(visitorMode(null, 1, now), "open");
assert.equal(dayStart(now), "2026-12-28T00:00:00.000Z");
assert.equal(KEPT_DAYS, MAX_SERVER_PRICE_AGE_DAYS, "one answer to how old a price may be");

// The route, in the order that keeps it cheap and keeps it honest.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8"), route = read("apps/public/app/api/price/route.js");
const order = ["return answer(held);", "passIsValid(request", "MAX_REQUESTS_PER_HOUR) {", "visitorMode(usage", "parsed = await fetchFromSoldComps"].map((s) => route.indexOf(s));
assert.ok(order.every((x, i) => x > 0 && (!i || x > order[i - 1])), "cache, then the bot check, then the limit, then the share, then the money");
assert.match(route, /if \(held && sold && !trusted\)/, "the tracker is never handed an old look as today's");
assert.match(read("apps/public/app/api/usage/route.js"), /if \(!isTrustedCaller\(request\)\) return NextResponse\.json\(\{ ok: false \}, \{ status: 401 \}\)/);
const screen = read("apps/public/app/card/[q]/CardScreen.js");
assert.match(screen, /pending \|\| !d\.listingsKnown \?/, "not having looked is never \"None for sale\"");
assert.match(screen, /Sales looked up \{longDate/, "a price we've held says when it's from");
for (const f of ["scripts/track-sold.mjs", "scripts/warm-cardpages.mjs"]) assert.match(read(f), /await lookups\(BASE\)/, `${f} asks what's left first`);
console.log("check-budget: ok");
