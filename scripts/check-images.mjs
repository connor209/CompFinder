/**
 * The rules that decide which picture goes with which card.
 *
 *   node scripts/check-images.mjs      (or: npm run check)
 *
 * No network, no database — every case here is a real pairing from the
 * 2026-08-23 match run, kept because each one is somewhere a reasonable rule
 * gets it wrong. The failure that matters is not a missing image, it's the
 * WRONG image: a picture is the most confident-looking thing on the page, and
 * one of the wrong card discredits the price beside it.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import {
  numKey, setFamily, nameAgrees, imageUrls, indexByNumber, matchCard,
  tcgdexCards, pokemontcgCards
} from "./lib/card-images.mjs";
import { drawableArt } from "../apps/public/lib/share-card.js";

const HERE = dirname(fileURLToPath(import.meta.url));

let failures = 0;
const fail = (m) => { console.error(`  ${m}`); failures++; };
const eq = (label, got, want) => { if (got !== want) fail(`${label} — expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`); };

// --- numbers ----------------------------------------------------------------
// Ours are zero-padded, theirs are padded differently in every sub-set.
const NUMBERS = [
  ["060", "60"], ["60", "60"], ["2", "2"], ["002", "2"],
  ["SV99", "sv99"], ["SV099", "sv99"], ["SV9", "sv9"], ["SV009", "sv9"],
  ["TG24", "tg24"], ["TG01", "tg1"], ["GG59", "gg59"], ["GG01", "gg1"],
  ["sv40", "sv40"], ["SV40", "sv40"],
  // Left alone rather than mangled: a slash form or a stray word isn't a
  // number we can normalise, and guessing at one invites a wrong match.
  ["161/131", "161/131"], ["", ""], ["promo", "promo"]
];
for (const [input, want] of NUMBERS) eq(`numKey(${JSON.stringify(input)})`, numKey(input), want);
// The padding rule must not merge two genuinely different cards.
if (numKey("SV1") === numKey("SV10")) fail("numKey: SV1 and SV10 must stay distinct");
if (numKey("1") === numKey("10")) fail("numKey: 1 and 10 must stay distinct");

// --- set families -----------------------------------------------------------
const THEIR_SETS = [
  { id: "swsh4.5", name: "Shining Fates" },
  { id: "swsh4.5sv", name: "Shining Fates Shiny Vault" },
  { id: "sm115", name: "Hidden Fates" },
  { id: "sma", name: "Hidden Fates Shiny Vault" },
  { id: "swsh11", name: "Lost Origin" },
  { id: "swsh11.5tg", name: "Lost Origin Trainer Gallery" },
  { id: "swsh12.5", name: "Crown Zenith" },
  { id: "swsh12.5gg", name: "Crown Zenith Galarian Gallery" },
  { id: "sv08.5", name: "Prismatic Evolutions" },
  { id: "base3", name: "Base Set" },
  { id: "base4", name: "Base Set 2" },
  { id: "ex2", name: "Dragon" },
  { id: "ex15", name: "Dragon Frontiers" },
  { id: "sm7.5", name: "Dragon Majesty" },
  { id: "dv1", name: "Dragon Vault" },
  { id: "base5", name: "Team Rocket" },
  { id: "ex7", name: "Team Rocket Returns" },
  { id: "xy1", name: "XY" },
  { id: "xyp", name: "XY Black Star Promos" },
  { id: "tk-xy-b", name: "XY trainer Kit (Bisharp)" },
  { id: "cel25", name: "Celebrations" },
  { id: "cel25cc", name: "Celebrations Classic Collection" },
  { id: "ex10", name: "Unseen Forces" },
  { id: "svp", name: "SVP Black Star Promos" }
];
const family = (name) => setFamily(name, THEIR_SETS).map((s) => s.id);

eq("family: Shining Fates", family("Shining Fates").join(","), "swsh4.5,swsh4.5sv");
// The ids have nothing in common here — the name is the only link.
eq("family: Hidden Fates", family("Hidden Fates").join(","), "sm115,sma");
eq("family: Lost Origin", family("Lost Origin").join(","), "swsh11,swsh11.5tg");
eq("family: Crown Zenith", family("Crown Zenith").join(","), "swsh12.5,swsh12.5gg");
eq("family: a set with no sub-set", family("Prismatic Evolutions").join(","), "sv08.5");
eq("family: an unknown set", family("WCD 2024").join(","), "");
// Cardmarket prefixes the 2003-2007 era with "EX "; tcgdex names the set.
// Around a thousand cards turn on this one prefix.
eq("family: EX-era prefix", family("EX Unseen Forces").join(","), "ex10");
eq("family: EX Dragon is Dragon, not Dragon Frontiers", family("EX Dragon").join(","), "ex2");
// Only on an exact match of what's left — it must not reach for a lookalike.
eq("family: EX + nonsense stays unmatched", family("EX Nothing Like This").join(","), "");
// One set, three names. The alias has to reach whichever source is being
// asked — tcgdex writes "SVP Black Star Promos", pokemontcg.io writes
// "Scarlet & Violet Black Star Promos", and ours is "SV Black Star Promos".
eq("family: the SVP alias", family("SV Black Star Promos").join(","), "svp");
eq("family: the other SVP alias",
  setFamily("SV Black Star Promos", [{ id: "svp", name: "Scarlet & Violet Black Star Promos" }])
    .map((x) => x.id).join(","), "svp");
// Sets whose names extend another set's name but are separate products. Each
// of these was merged by the first version of the rule, and merging any of
// them puts one card's art on another card's number.
const NOT_SUBSETS = [
  ["Base Set", "base3", "Base Set 2"],
  ["Dragon", "ex2", "Dragon Frontiers / Majesty / Vault"],
  ["Team Rocket", "base5", "Team Rocket Returns"],
  ["XY", "xy1", "XY Black Star Promos and eight Trainer Kits"],
  ["Celebrations", "cel25", "Celebrations Classic Collection"]
];
for (const [parent, parentId, why] of NOT_SUBSETS) {
  eq(`family: ${parent} must not swallow ${why}`, family(parent).join(","), parentId);
}

// --- names ------------------------------------------------------------------
// The catalogue and tcgdex write the same card differently in three ways that
// between them refused 1,477 real pairings on the first full run.
const SAME_CARD = [
  // Spacing of the Mega prefix.
  ["MAggron EX", "M Aggron EX"],
  ["MGardevoir EX", "M Gardevoir EX"],
  // Symbols spelled out on our side.
  ["Nidoran [M]", "Nidoran\u2642"],
  ["Nidoran [F]", "Nidoran\u2640"],
  ["Giovanni's Nidoran [F]", "Giovanni's Nidoran\u2640"],
  // The δ already says Delta Species; Cardmarket writes both.
  ["Pikachu \u03b4 Delta Species", "Pikachu \u03b4"],
  ["Deoxys \u03b4 Delta Species", "Deoxys \u03b4"],
  // One letter apart, and the same card since 1999.
  ["Imposter Professor Oak", "Impostor Professor Oak"]
];
for (const [ours, theirs] of SAME_CARD) {
  if (!nameAgrees(ours, theirs)) fail(`nameAgrees: ${ours} should match ${theirs}`);
}

// The tolerance that makes those work must not reach far enough to swap a
// card for its counterpart. Nidoran♂ and Nidoran♀ are one symbol apart, are
// different cards with different numbers, and are exactly the pair a loose
// rule puts the wrong picture on.
// Suffixes are the whole difference between four cards at four prices. This
// used to strip them, which quietly folded Charizard, Charizard ex, Charizard
// V and Charizard LV.X into one.
// Direction matters, and only THEIRS being longer is refused. The reverse —
// ours carrying LV.X or V where tcgdex writes the base name — is the DP promo
// case below, and is the same card written short.
const SUFFIX_CARDS = [
  ["Charizard", "Charizard V"],
  ["Charizard", "Charizard ex"],
  ["Charizard V", "Charizard VMAX"],
  ["Charizard", "Charizard LV.X"]
];
for (const [ours, theirs] of SUFFIX_CARDS) {
  if (nameAgrees(ours, theirs)) fail(`nameAgrees: ${ours} must NOT match ${theirs} — a suffix is a different card`);
}

// Written differently by us and tcgdex, same card. Each of these was a whole
// era's worth of refusals on the 32,365-row run.
const REWRITTEN = [
  ["Dialga Lv.68", "Dialga"],                    // printed level, all of DP
  ["Torterra Lv.45", "Torterra"],
  ["Espeon Gold Star", "Espeon \u2606"],           // spelled vs the symbol
  // The five Holon-era Gold Stars, which tcgdex writes as a word where it
  // writes every other one as the symbol. All five are chase cards.
  ["Pikachu Gold Star", "Pikachu Star"],
  ["Mewtwo Gold Star", "Mewtwo Star"],
  ["Metagross Gold Star", "Metagross Star"],
  ["Rainbow Energy Delta", "\u03b4 Rainbow Energy"] // and at the other end
];
for (const [ours, theirs] of REWRITTEN) {
  if (!nameAgrees(ours, theirs)) fail(`nameAgrees: ${ours} should match ${theirs}`);
}

// Our side carrying a variant suffix theirs omits — the whole LV.X promo run,
// and the direction Cardmarket is consistently more verbose in.
const OURS_LONGER = [
  ["Dialga LV.X", "Dialga"],
  ["Charizard [G] LV.X", "Charizard G"],      // SP-era owner mark, bracketed
  ["Garchomp [C] LV.X", "Garchomp C"],
  ["Team Magma's Baltoy (Fighting) (Peck)", "Team Magma's Baltoy"],  // two of them
  ["Charizard LV.X", "Charizard"],
  ["Zacian V", "Zacian"]
];
for (const [ours, theirs] of OURS_LONGER) {
  if (!nameAgrees(ours, theirs)) fail(`nameAgrees: ${ours} should match ${theirs}`);
}
// Never the other way. Accepting THEIR longer name would silently upgrade our
// plain card to a V, which is a different card at a different price.
if (nameAgrees("Dialga", "Dialga LV.X")) fail("nameAgrees: theirs must not be the longer one");
if (nameAgrees("Charizard", "Charizard V")) fail("nameAgrees: theirs must not be the longer one");
// And the extra text has to be a variant, not anything at all: V and VMAX are
// two cards, and "ours is longer" alone would merge them.
if (nameAgrees("Pikachu VMAX", "Pikachu V")) fail("nameAgrees: VMAX is not V");
if (nameAgrees("Charizard VSTAR", "Charizard V")) fail("nameAgrees: VSTAR is not V");
// The Gold Star rule reads a TRAILING "star" and nothing else: VSTAR has no
// word boundary before it, and the word appears mid-name on real cards.
if (nameAgrees("Pikachu VSTAR", "Pikachu Gold Star")) fail("nameAgrees: VSTAR is not a Gold Star");
if (nameAgrees("Pikachu Star", "Mewtwo Star")) fail("nameAgrees: two Gold Stars are still two cards");
if (!nameAgrees("Team Star Grunt", "Team Star Grunt")) fail("nameAgrees: a mid-name star is just a word");
if (nameAgrees("Rattata Alolan", "Rattata")) fail("nameAgrees: a regional form is a different card");

const DIFFERENT_CARDS = [
  ["Nidoran [M]", "Nidoran [F]"],
  ["Nidoran\u2642", "Nidoran\u2640"],
  ["Nidoran [M]", "Nidoran\u2640"],
  ["Nidoking", "Nidoqueen"],
  ["Zacian V", "Zamazenta V"],
  ["Mew", "Mewtwo"]
];
for (const [ours, theirs] of DIFFERENT_CARDS) {
  if (nameAgrees(ours, theirs)) fail(`nameAgrees: ${ours} must NOT match ${theirs}`);
}

// Their name often carries a disambiguator ours doesn't. At one number in one
// set there is only one card, so a parenthetical can't be what tells two
// apart — refusing these would throw away art for cards matched correctly.
if (!nameAgrees("Professor's Research", "Professor's Research (Professor Oak)")) {
  fail("nameAgrees: a parenthetical suffix should not block a match");
}
if (!nameAgrees("Boss's Orders", "Boss's Orders (Ghetsis)")) fail("nameAgrees: Boss's Orders");
if (!nameAgrees("Umbreon ex", "Umbreon EX")) fail("nameAgrees: suffix casing");
if (!nameAgrees("N's Zoroark ex", "N's Zoroark ex")) fail("nameAgrees: apostrophes");
// And the guard still has to bite.
if (nameAgrees("Charizard", "Blastoise")) fail("nameAgrees: different cards must not match");
if (nameAgrees("Umbreon ex", "Espeon ex")) fail("nameAgrees: different Pokémon must not match");
if (nameAgrees("", "Charizard")) fail("nameAgrees: an empty name must never agree");

// --- image urls -------------------------------------------------------------
const urls = imageUrls("https://assets.tcgdex.net/en/sv/sv08.5/161");
eq("small url", urls.small, "https://assets.tcgdex.net/en/sv/sv08.5/161/low.webp");
eq("large url", urls.large, "https://assets.tcgdex.net/en/sv/sv08.5/161/high.png");
eq("a trailing slash doesn't double up", imageUrls("https://x/1/").small, "https://x/1/low.webp");
eq("no base means no url", imageUrls(null).small, null);

// --- one card shape, whatever answered --------------------------------------
// Each source describes a card its own way and the matcher must know neither.
const fromTcgdex = tcgdexCards([
  { id: "sv08.5-161", localId: "161", name: "Umbreon ex", image: "https://assets.tcgdex.net/en/sv/sv08.5/161" },
  // Listed, but they hold no art for it. A gap, not a match with a null URL —
  // which is the whole of Shining Fates Shiny Vault on tcgdex.
  { id: "sv08.5-162", localId: "162", name: "Sylveon ex", image: null }
]);
eq("tcgdex small", fromTcgdex[0].small, "https://assets.tcgdex.net/en/sv/sv08.5/161/low.webp");
eq("tcgdex large", fromTcgdex[0].large, "https://assets.tcgdex.net/en/sv/sv08.5/161/high.png");
eq("tcgdex number", fromTcgdex[0].localId, "161");
eq("tcgdex with no art", fromTcgdex[1].small, null);

const fromPokemontcg = pokemontcgCards([
  {
    id: "swsh45sv-SV107", name: "Charizard VMAX", number: "SV107",
    images: {
      small: "https://images.pokemontcg.io/swsh45sv/SV107.png",
      large: "https://images.pokemontcg.io/swsh45sv/SV107_hires.png"
    }
  },
  { id: "swsh45sv-SV108", name: "Centiskorch V", number: "SV108" }
]);
// Their number lives under a different key, and their URLs are given rather
// than derived — nothing here appends an extension to anything.
eq("pokemontcg number", fromPokemontcg[0].localId, "SV107");
eq("pokemontcg small", fromPokemontcg[0].small, "https://images.pokemontcg.io/swsh45sv/SV107.png");
eq("pokemontcg large", fromPokemontcg[0].large, "https://images.pokemontcg.io/swsh45sv/SV107_hires.png");
eq("pokemontcg with no images object", fromPokemontcg[1].small, null);
// Already a PNG, so share.png's low.webp → high.png swap has nothing to do and
// must not mangle it.
eq("pokemontcg art is drawable as-is", drawableArt(fromPokemontcg[0].small), fromPokemontcg[0].small);

// --- the whole decision -----------------------------------------------------
const cardsBySetId = new Map([
  ["swsh4.5", tcgdexCards([
    { id: "swsh4.5-1", localId: "1", name: "Bulbasaur", image: "https://a/swsh4.5/1" },
    // A plain number that also exists in the vault: the parent must win.
    { id: "swsh4.5-72", localId: "072", name: "Zacian V", image: "https://a/swsh4.5/72" }
  ])],
  ["swsh4.5sv", tcgdexCards([
    { id: "swsh4.5sv-SV099", localId: "SV099", name: "Skwovet", image: null },
    { id: "swsh4.5sv-SV007", localId: "SV007", name: "Blipbug", image: "https://a/sv/7" },
    { id: "swsh4.5sv-72", localId: "72", name: "Something Else", image: "https://a/sv/72" }
  ])]
]);
const idx = indexByNumber(setFamily("Shining Fates", THEIR_SETS), cardsBySetId);

eq("matched", matchCard({ name: "Bulbasaur", number: "001" }, idx).outcome, "matched");
eq("matched url", matchCard({ name: "Bulbasaur", number: "001" }, idx).small, "https://a/swsh4.5/1/low.webp");
// Padded on their side, unpadded on ours.
eq("sub-set match across padding", matchCard({ name: "Blipbug", number: "SV7" }, idx).outcome, "matched");
// They list the card but have no art for it — a gap, and it must be reported
// as one rather than as a match with a null URL.
eq("listed with no art", matchCard({ name: "Skwovet", number: "SV99" }, idx).outcome, "no-art");
eq("number we don't have", matchCard({ name: "Whatever", number: "999" }, idx).outcome, "no-number");
eq("name guard bites", matchCard({ name: "Charizard", number: "001" }, idx).outcome, "name-clash");
// The parent's card, not the vault's, for a plain number present in both.
eq("parent wins a collision", matchCard({ name: "Zacian V", number: "72" }, idx).theirId, "swsh4.5-72");
// Accepts either of our column namings, since the backfill reads catalogue
// rows and the probe reads audit fixtures.
eq("collector_number works too", matchCard({ name: "Bulbasaur", collector_number: "1" }, idx).outcome, "matched");

// Promo sets number their cards SWSH001 where our catalogue holds the bare
// number — about 1,200 cards across the six Black Star Promos sets.
const PROMOS = [{ id: "swshp", name: "SWSH Black Star Promos" }];
const promoIdx = indexByNumber(setFamily("SWSH Black Star Promos", PROMOS), new Map([["swshp", tcgdexCards([
  { id: "swshp-SWSH001", localId: "SWSH001", name: "Zacian V", image: "https://a/1" },
  { id: "swshp-SWSH002", localId: "SWSH002", name: "Zamazenta V", image: "https://a/2" }
])]]));
for (const num of ["1", "001", "SWSH001", "SWSH1"]) {
  eq(`promo number ${num}`, matchCard({ name: "Zacian V", number: num }, promoIdx).outcome, "matched");
}

// The digits-only fallback must stand down where it would be guessing. Here
// both halves of the family carry a 500 under different prefixes and neither
// is a bare "500", so the digits alone cannot say which — and picking either
// would put one card's picture on the other.
const AMBIG_SETS = [{ id: "p", name: "Ambiguous" }, { id: "p2", name: "Ambiguous Shiny Vault" }];
const ambiguous = indexByNumber(setFamily("Ambiguous", AMBIG_SETS), new Map([
  ["p", tcgdexCards([{ id: "p-A500", localId: "A500", name: "Alpha", image: "https://a/a" }])],
  ["p2", tcgdexCards([{ id: "p2-SV500", localId: "SV500", name: "Beta", image: "https://a/b" }])]
]));
eq("ambiguous digits are refused", matchCard({ name: "Alpha", number: "500" }, ambiguous).outcome, "no-number");
// Unambiguous digits still resolve.
eq("unambiguous digits resolve", matchCard({ name: "Zacian V", number: "1" }, promoIdx).outcome, "matched");
// And a number that already carries a prefix never falls back to digits: if
// SV7 isn't there, the answer is no, not "here is number 7".
eq("a prefixed number doesn't fall back", matchCard({ name: "Zacian V", number: "TG1" }, promoIdx).outcome, "no-number");

// --- one place knows where the pictures come from ---------------------------
// Two sources now, and the reason to keep both behind lib/image-sources.mjs is
// that the probe already drifted once: it looked our set names up exactly
// where the backfill used setFamily, and reported a thousand EX-era cards as
// belonging to sets tcgdex had never heard of. A second script reaching for an
// API host of its own is how that happens again.
const SOURCE_HOSTS = /api\.tcgdex\.net|api\.pokemontcg\.io|tcgcsv\.com\/tcgplayer/;
const OWNER = "lib/image-sources.mjs";
for (const file of readdirSync(HERE).filter((f) => f.endsWith(".mjs"))) {
  const text = readFileSync(join(HERE, file), "utf8");
  if (SOURCE_HOSTS.test(text)) fail(`${file} names an image API host directly — ask ${OWNER} instead`);
}
{
  const text = readFileSync(join(HERE, "lib", "image-sources.mjs"), "utf8");
  if (!SOURCE_HOSTS.test(text)) fail(`${OWNER} should be the one place the image APIs are named`);
  // A source that can't answer must never look like a source that answered
  // with nothing: that writes "no art" onto every card in a set nobody read.
  if (!/return null;/.test(text)) fail(`${OWNER} must return null for an unanswered call`);
}

if (failures) {
  console.error(`\nimages: ${failures} case(s) failed.`);
  process.exit(1);
}
console.log(`images: ${NUMBERS.length} number, ${SAME_CARD.length + DIFFERENT_CARDS.length + SUFFIX_CARDS.length + REWRITTEN.length + OURS_LONGER.length} name, plus set-family, two-source and match cases hold.`);
