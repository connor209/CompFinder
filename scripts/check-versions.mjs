/** Which card and which version of it an address means, and that a version is priced on its own sales (Last Comp). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { namesCard, pickKnown } from "../apps/public/lib/known-card.js";
import { printingsOf } from "../apps/public/lib/printings.js";
import { onlyVariant, splitVariant, withVariant } from "../apps/public/lib/variants.js";

const split = (q) => { const { base, key } = splitVariant(q); return `${base} | ${key}`; };
for (const [q, want] of [
  ["Oddish 001 Lost Origin reverse holo", "Oddish 001 Lost Origin | reverse"],
  ["Exeggcute 001 Prismatic Evolutions master ball", "Exeggcute 001 Prismatic Evolutions | masterball"],
  ["Machamp 8 Base Set 1st edition", "Machamp 8 Base Set | firsted"],
  // Cards of their own, not a version of anything.
  ["Poke Ball 185 Scarlet & Violet", "Poke Ball 185 Scarlet & Violet | any"], ["Master Ball", "Master Ball | any"], ["Reverse Valley 110 BREAKpoint", "Reverse Valley 110 BREAKpoint | any"]
]) assert.equal(split(q), want, q);
for (const key of ["reverse", "pokeball", "masterball", "cosmos", "cracked", "firsted", "shadowless"]) assert.equal(splitVariant(withVariant("Oddish 001 Lost Origin", key)).key, key, `a link to ${key} reads back as it`);
assert.equal(withVariant("Oddish 001 Lost Origin", "any"), "Oddish 001 Lost Origin");

const comp = (title) => ({ title, _source: { title } });
const titles = ["Exeggcute 001/131 Prismatic Evolutions", "Exeggcute 001/131 Reverse Holo", "Exeggcute 001/131 Poke Ball Holo", "Exeggcute 001/131 Master Ball Pattern"].map(comp);
const mine = (key) => onlyVariant(titles, key, "Exeggcute").mine.length;
assert.deepEqual(["any", "pokeball", "masterball"].map(mine), [4, 1, 1], "a ball pattern is priced on its own sales alone");
const ball = onlyVariant(titles, "masterball", "Exeggcute");
assert.equal(ball.mine.length + ball.others.length, 4, "every sale is in one or the other");
assert.ok(!/ball/i.test(ball.mine[0].title) && /Master Ball/.test(ball.said.get(ball.mine[0]._source)), "judged without the pattern's words, shown with them");
assert.ok(onlyVariant(titles, "reverse", "Exeggcute").others.every((c) => /ball/i.test(c.title)), "a ball pattern is never a reverse holo");
assert.equal(onlyVariant([comp("Machamp 8/102 1st Ed Base Set"), comp("Machamp 8/102 Base Set")], "firsted", "Machamp").mine.length, 1);

const low = { number: "001", rarity: "Common" };
for (const [set, n] of [["Lost Origin", 2], ["Base Set", 1], ["Jungle", 1], ["SWSH Black Star Promos", 1], ["Celebrations", 1], ["Prismatic Evolutions", 4]]) assert.equal(printingsOf(set, low).length, n, set);
assert.equal(printingsOf("Lost Origin", { number: "TG06", rarity: "Holo Rare" }).length, 1, "a Trainer Gallery card has no reverse holo");

const row = (cardmarket_id, name, collector_number, extra = {}) => ({ cardmarket_id, name, collector_number, rarity: "Common", expansion: "Lost Origin", expansion_code: "LOR", game: "pokemon", image_small: `https://x/${cardmarket_id}.webp`, ...extra });
const rows = [row(1, "Oddish", "001"), row(2, "Oddish", "001", { rarity: "Promo" }), row(3, "Gloom", "002")];
assert.deepEqual(namesCard("PSA 10 Oddish 001 Lost Origin reverse holo")?.set, "Lost Origin");
assert.equal(namesCard("oddish"), null, "nothing to look up without a number and a set");
assert.equal(Number(pickKnown(rows, "Oddish 001 Lost Origin").id), 1, "the ordinary copy");
assert.equal(pickKnown(rows, "Vileplume 003 Lost Origin"), null, "or nobody: never the nearest");

const read = (f) => readFileSync(new URL(`../apps/public/${f}`, import.meta.url), "utf8");
const screen = read("app/card/[q]/CardScreen.js");
assert.ok(/known=\{card\}/.test(read("app/card/[q]/page.js")) && screen.indexOf("<CardArt src={c.image}") > 0 && screen.indexOf("<CardArt src={c.image}") < screen.indexOf('state.status === "choose"'), "the picture is up while the price is looked for");
assert.ok(screen.lastIndexOf("<VersionsPanel") < screen.indexOf('<span className="seg">'), "the versions come before the price");
assert.ok(!/api\/price|soldcomps/i.test(read("lib/known-card.js").replace(/\/\*[\s\S]*?\*\//g, "")), "knowing a card never costs a lookup");
assert.match(read("app/api/resolve/route.js"), /data === null\) return NextResponse\.json\(\{ ok: false/, "couldn't look isn't no such card");
assert.equal((read("app/SearchField.js").match(/<CardArt /g) || []).length, 2, "both lists under the search box have pictures");
console.log("✓ card versions");
