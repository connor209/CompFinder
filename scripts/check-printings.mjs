/**
 * What the set and card pages say each version of a card sells for: which prices
 * are shown, when a guide stands in, and that nothing there can spend a lookup.
 */
import { readFileSync } from "node:fs";
import { MIN_SALES, printingsOf, rangeOf, versionsOf } from "../apps/public/lib/printings.js";
import { VARIANTS } from "../apps/public/lib/variants.js";
import { ordinary } from "../apps/public/lib/printings-store.js";

let n = 0, bad = 0;
const eq = (what, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.error(`FAIL ${what}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); } };
const set = "Prismatic Evolutions", gauges = [{ printing: "plain", low: 99, high: 124, lists: 11 }, { printing: "reverse", low: 99, high: 146, lists: 26 }, { printing: "pokeball", low: 195, high: 249, lists: 11 }];
const say = (row, found, more = {}) => versionsOf({ set, row, found, gauges, ...more }).map((v) => (v.pence ? `${v.printing} ${v.pence}/${v.used}` : v.low ? `${v.printing} ${v.low}-${v.high}` : v.printing));
const common = { number: "001", rarity: "Common" };

eq("a common in a pattern set has four versions", printingsOf(set, common), ["plain", "reverse", "pokeball", "masterball"]);
eq("a Trainer has no Master Ball one", printingsOf(set, { number: "101", rarity: "Uncommon" }), ["plain", "reverse", "pokeball"]);
eq("an ex has only itself", printingsOf(set, { number: "006", rarity: "Double Rare" }), ["plain"]);
eq("an ordinary set has two", printingsOf("Surging Sparks", common), ["plain", "reverse"]);
eq("Exeggcute, off the real sweep", say(common, { plain: { pence: 99, used: 1 }, reverse: { pence: 117, used: 4 }, pokeball: { pence: 213, used: 3 }, masterball: { pence: 491, used: 10 } }), ["plain 99-124", "reverse 117/4", "pokeball 213/3", "masterball 491/10"]);
eq("two sales are never a price", [MIN_SALES, say(common, { masterball: { pence: 491, used: 2 } })[3]], [3, "masterball"]);
// Okidogi 057, an ordinary rare at £11.62 on three sales: another version's sales with nothing in the title to say so.
eq("a price far over the going rate on three sales isn't shown", say({ number: "057", rarity: "Rare" }, { plain: { pence: 1162, used: 3 } })[0], "plain");
eq("nor where the set has no lists to go by", versionsOf({ set: "Shrouded Fable", row: { number: "019", rarity: "Common" }, found: { plain: { pence: 1345, used: 3 } } })[0].pence, undefined);
eq("on five it is", say({ number: "057", rarity: "Rare" }, { plain: { pence: 1162, used: 5 } })[0], "plain 1162/5");
eq("nor is it swapped for a guide on a rare", say({ number: "057", rarity: "Rare" }, {})[0], "plain");
eq("a dear common gets no guide", say(common, {}, { guide: 900 }), ["plain", "reverse", "pokeball", "masterball"]);
eq("the page's own price wins", say(common, { plain: { pence: 300, used: 9 } }, { known: { pence: 250, used: 12 } })[0], "plain 250/12");
eq("a guide with one price says about", [rangeOf({ low: 99, high: 99 }), rangeOf({ low: 99, high: 100 }), rangeOf({ low: 99, high: 146 })], ["about £0.99", "about £0.99", "£0.99 to £1.46"]);
eq("an ex never gets a guide", say({ number: "006", rarity: "Double Rare" }, {}), ["plain"]);
eq("a number is read by its first ordinary product", [...ordinary([{ cardmarket_id: 9, collector_number: "004", rarity: "Common" }, { cardmarket_id: 3, collector_number: "004", rarity: "Promo" }, { cardmarket_id: 5, collector_number: "004", rarity: "Common" }, { cardmarket_id: 1, collector_number: "SV1", rarity: "Common" }]).values()].map((r) => r.cardmarket_id), [5]);

const read = (p) => readFileSync(new URL(`../apps/public/${p}`, import.meta.url), "utf8");
const files = ["lib/printings.js", "lib/printings-store.js", "app/api/versions/route.js", "app/set/[slug]/SetCards.js", "app/set/[slug]/view.js"].map(read);
eq("nothing here can spend a lookup", files.filter((f) => /api\/price|soldcomps\.js|SOLDCOMPS|fetchSold/.test(f)).length, 0);
eq("the set page still opens when these can't be read", /try \{ all = await versions\(view\.name\); \} catch/.test(files[4]), true);
const setPage = read("app/set/[slug]/page.js");
eq("the set list is in the page, and not fetched after it", [/<SetCards cards=\{cards\}/.test(setPage), /fetch\(/.test(files[3])], [true, false]);
const drawn = read("app/VersionIcon.js");
eq("every version has a picture of its own", VARIANTS.filter((v) => !new RegExp(`^  ${v.key}: `, "m").test(drawn)).map((v) => v.key), []);
eq("a set page's icons have a legend, and each link says its name", [/className="verkey">\{legend\.map/.test(files[3]), /title=\{says\} aria-label=/.test(files[3])], [true, true]);
eq("the card page's have the name beside them", /<VersionIcon[^>]*\/>\s*<span[^>]*><b>\{v\.label\}/.test(read("app/card/[q]/VersionsPanel.js")), true);
eq("a card with no page of its own is nofollow", /rel=\{c\.page \? undefined : "nofollow"\}/.test(files[3]), true);
eq("both screens call a guide a guide", [/rough guide/.test(files[3]), ...[setPage, read("app/card/[q]/VersionsPanel.js")].map((f) => /guide/i.test(f) && /pick your card/.test(f))], [true, true, true]);
eq("the card page's own price is the ordinary one's", /headline=\{ordinary && d\.marketPence != null/.test(read("app/card/[q]/CardScreen.js")), true);

if (bad) { console.error(`${bad} of ${n} failed`); process.exit(1); }
console.log(`✓ ${n} card version checks`);
