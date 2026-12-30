/**
 * The graded sales our searches bring back, kept (apps/public/lib/slab-sales.js):
 * whose slab, what grade, is it this card, and that keeping them spends nothing.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readSlab, slabsOf } from "../apps/public/lib/slab-sales.js";
import { setOfSearch } from "./lib/bulk-sold.mjs";

const GRADED = "New (other)", RAW = "Pre-owned";
const say = (title, condition = "", name = "Mew") => { const s = readSlab({ title, condition }, { name }); return s && `${s.company || "?"} ${s.grade ?? "?"}${s.special ? "*" : ""}`; };
for (const [title, want, condition, name] of [
  // Real titles, 30 December 2026.
  ["ACE Grading 10 Serperior ex 164/086 Black Bolt 2025 Holo English SIR", "ACE 10", GRADED, "Serperior ex"],
  ["Articuno 161/159 Illustration Rare | Journey Together | Ace Gem Mint 10", "ACE 10", GRADED, "Articuno"],
  ["Pokémon TCG Eelektrik 031/086 Masterball  Black Bolt Ruby Grading 10", "Ruby 10", GRADED, "Eelektrik"],
  ["GetGraded 9.5 Galvantula Holo Pokémon TCG SV White Flare 117/086 IR 2025 EN", "GetGraded 9.5", GRADED, "Galvantula"],
  ["Ceruledge 197/191 Illustration Rare Holo SV08 Surging Sparks TAG Graded 10", "TAG 10", GRADED, "Ceruledge"],
  ["Rufflet 156/086 Sv11w: White Flare Holo (Japanese) PG10", "PG 10", GRADED, "Rufflet"],
  ["Durant ex 236/191 Surging Sparks Special Illustration Rare English HP190 Graded", "? ?", GRADED, "Durant ex"],
  ["Veluza Ex Journey Together 2025 Pokemon, 043/159, Grade 9 Slab", "? 9", GRADED, "Veluza ex"],
  // Written for the rules.
  ["CGC Pristine 10 Mew 5/10", "CGC 10*"], ["PSA GEM MINT 10 Mew", "PSA 10"], ["PSA10 Mew 1/2", "PSA 10"], ["BGS 9.5 Mew", "BGS 9.5"],
  ["Mew PSA 8 near mint 5/10", "PSA 8"], ["PSA 9 Mew not CGC 10", "? ?"],
  ["Mew 5/10 mint", null], ["TAG TEAM Mew 9/10", null], ["PSA 10 contender Mew", null], ["Mew ready for PSA 10", null],
  ["1999 Mew 3/64 1st Edition Jungle Holo PSA EX 5", "PSA 5"], ["2021 Mew #215 PSA NM-MT+ 8.5", "PSA 8.5"], ["Mew ex 5/10", null], ["BGS 9.5 PSA 10 Mew", "? ?"],
  // eBay's own word beats the title: this one's seller says it isn't graded.
  ["PSA 10 Mew", null, RAW]
]) assert.equal(say(title, condition, name), want, title);
assert.deepEqual(["1st Edition", "1st Ed.", "Unlimited", ""].map((w) => readSlab({ title: `PSA 9 Mew ${w}` }).first), [true, true, false, false], "the two print runs are kept apart");

const card = { id: 1, name: "Greninja ex", number: "214", set: "Twilight Masquerade", rarity: "Special Illustration Rare", q: "Greninja ex 214 Twilight Masquerade" };
const comp = (title, i, more = {}) => ({ title, itemPricePence: 9000, postagePence: 150, condition: GRADED, itemLocation: null, _source: { itemId: String(i), endedAt: "2026-12-01" }, ...more });
const kept = slabsOf(card, [comp("Greninja EX 214/167 Ace Gem Mint 10 Twilight Masquerade SIR", 1), comp("PSA 10 Greninja ex 214/167", 2, { itemLocation: "from Japan" }),
  comp("Greninja ex 214/167 Japanese PSA 10", 3), comp("Greninja ex 106/167 PSA 10", 4), comp("Greninja ex 214/167 proxy PSA 10", 5), comp("Greninja ex 214/167 raw", 6, { condition: RAW }),
  comp("Mewtwo 214/167 PSA 10", 7), comp("Greninja ex 214/167 JP 2024 PSA 10", 9), comp("Greninja ex SV6a 214/167 PSA 10", 10), comp("Greninja ex 214/167 PSA 10 Sequential Set", 11), comp("Greninja ex 214/167 PSA 10", 8, { _source: { itemId: "8" } })]);
assert.deepEqual(kept.map((s) => [s.item_id, s.company, s.pence, s.uk]), [["1", "ACE", 9150, true], ["2", "PSA", 9150, false]], "only this card, in English, with a date");

assert.equal(setOfSearch("uk sellers only: surging sparks reverse (001,002) -ball"), "Surging Sparks");
assert.equal(setOfSearch("uk sellers only: reverse (175/198,176/198) -choose"), "Scarlet & Violet");
assert.equal(setOfSearch("uk sellers only: stellar crown (choose,pick,select,singles) reverse -ball"), null, "a list is no card's sale");
assert.equal(setOfSearch("umbreon ex 161 prismatic evolutions"), null);

const job = readFileSync(new URL("keep-slabs.mjs", import.meta.url), "utf8"), flow = readFileSync(new URL("../.github/workflows/track-sold.yml", import.meta.url), "utf8");
assert.ok(!/api\/price|SOLDCOMPS|fetch\(/.test(job), "keeping them must spend no lookups");
assert.ok(flow.indexOf("keep-slabs.mjs") > flow.indexOf("track-sold.mjs --") || flow.indexOf("keep-slabs.mjs") > flow.indexOf("node scripts/track-sold.mjs"), "after the morning's searches");
const sql = readFileSync(new URL("../supabase/migrations/068_slab_sales.sql", import.meta.url), "utf8");
assert.match(sql, /security_invoker = on/); assert.match(sql, /revoke all on public\.slab_sales, public\.slab_prices from anon, authenticated/);
assert.ok(!/title|seller_name|buyer_name/.test(sql.replace(/--.*/g, "")), "no titles, buyers or sellers kept");
console.log("✓ graded sales");
