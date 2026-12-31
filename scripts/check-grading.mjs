/**
 * "Is it worth grading?" on Last Comp's card pages, and /grading.
 *
 *   node scripts/check-grading.mjs      (or: npm run check)
 *
 * The arithmetic as a table, then the things it must refuse to say. The
 * expensive fault here is a confident "yes": somebody sends a card away and
 * pays for it on the strength of two odd sales.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_POSTAGE_PENCE, FEE_FIXED_PENCE, FEE_RATE, assessAsk, feeWords, netPence, privateNetPence } from "../apps/public/lib/verdict.js";
import {
  BOARD_SIZE, EXAMPLE_FEE, MIN_BOARD, MIN_SALES, boardRow, companiesIn, costWords, forgetCosts,
  gradingAnswer, gradingBoard, inOrder, parseCost, rawSide, rawTooLow, readCosts, saveCosts, ukTiers
} from "../apps/public/lib/grading.js";
import { loneHigh } from "../apps/public/lib/grading.js";
import { derive } from "../apps/public/lib/use-card.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(ROOT, "apps/public", p), "utf8");
const code = (p) => read(p).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
let failed = 0, ran = 0;
const ok = (name, cond) => { ran++; if (!cond) { failed++; console.error(`  ${name}`); } };
const eq = (name, got, want) => ok(`${name}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`, JSON.stringify(got) === JSON.stringify(want));

const tier = (grade, medianPence, count = 5, company = "PSA") => ({ key: `${company} ${grade}`, label: `${company} ${grade}`, company, grade, count, medianPence });
const raw = (pence, count = 10) => ({ pence, count, nm: false });
const ask = (r, tiers, fee = 1800, post = 0, company = "PSA") => gradingAnswer({ raw: r, tiers, company, feePence: fee, postPence: post });

/* -- the sums, worked by hand at 13.5% + 48p with £1.35 postage, which is already in the price */
eq("the fees this table was worked at", [FEE_RATE, FEE_FIXED_PENCE, DEFAULT_POSTAGE_PENCE], [0.135, 48, 135]);
eq("the fee in words", feeWords(), "13.5% and 48p an order (36p up to £10)");
for (const [pence, want] of [[5000, 4142], [10000, 8467], [20000, 17117], [1000, 694], [300, 89], [0, -171]]) eq(`kept from ${pence}p`, netPence(pence), want);
eq("the same sum the asking-price box uses", assessAsk({ askPence: 100, marketPence: 10000 }).netIfResold, netPence(10000));

// eBay's own examples of what the buyer sees: £5.45 for a £5 item. Then one card at each step, postage on top.
for (const [item, seen] of [[500, 545], [2000, 2150], [30000, 31270], [400000, 408670], [500000, 508670]]) eq(`a private seller's ${item}p`, privateNetPence(seen + 135), item);
ok("nobody keeps more than the buyer paid, or less for charging more", [200, 300, 1000, 2284, 2286, 31405, 408805, 900000].every((p, i, a) => privateNetPence(p) < p && (!i || privateNetPence(p) > privateNetPence(a[i - 1]))));
for (const f of ["app/collection/Collection.js", "app/card/[q]/workings/Workings.js"]) ok(`${f} asks for the sum and never does its own`, !/FEE_RATE|FEE_FIXED/.test(code(f)) && /privateNetPence/.test(code(f)) && /[^e]netPence/.test(code(f)));

// raw, slab, grading, postage, better off by
for (const [r, slab, fee, post, want] of [
  [5000, 20000, 1800, 0, 17117 - 4142 - 1800],
  [5000, 20000, 1800, 1500, 17117 - 4142 - 3300],
  [5000, 10000, 1800, 1500, 1025],
  [5000, 10000, 4325, 0, 0],
  [5000, 5000, 1800, 0, -1800],
  [5000, 10000, null, null, 4325]
]) eq(`raw ${r}, slab ${slab}, fee ${fee}, post ${post}`, ask(raw(r), [tier(10, slab)], fee, post).rows[0].diff, want);

/* -- the headline: the lowest grade you come out ahead at ------------------ */
// raw keeps £42.90. A 10 at £200 is £112.12 up; a 9 at £60 is £9.35 down.
const said = (a) => [a.headline, a.detail];
eq("you need a 10", said(ask(raw(5000), [tier(9, 6000), tier(10, 20000)])),
  ["You need a PSA 10.", "It leaves you £112 better off. A PSA 9 loses you £9.35."]);
eq("a 9 will do", said(ask(raw(5000), [tier(10, 40000), tier(9, 20000), tier(8, 5000)])),
  ["You need a PSA 9 or better.", "It leaves you £112 better off. A PSA 8 loses you £18.00."]);
eq("even a 10 loses", said(ask(raw(5000), [tier(10, 6000), tier(9, 5000)])), ["Not at today’s prices.", "Even a PSA 10 loses you £9.35."]);
eq("breaking exactly even isn't ahead", said(ask(raw(5000), [tier(10, 10000)], 4325)), ["Not at today’s prices.", "Even a PSA 10 leaves you no better off."]);
eq("an ACE, not a ACE", said(ask(raw(5000), [tier(10, 20000, 5, "ACE"), tier(9, 6000, 5, "ACE")], 1800, 0, "ACE")),
  ["You need an ACE 10.", "It leaves you £112 better off. An ACE 9 loses you £9.35."]);
eq("the visitor's own cost can flip it", ask(raw(5000), [tier(10, 10000), tier(9, 6000)], 3000, 2000).win, null);
ok("a thin win says it's thin", /only just pays/.test(ask(raw(5000), [tier(10, 7600), tier(9, 5000)]).headline)
  && /close enough to go either way/.test(ask(raw(5000), [tier(10, 7600), tier(9, 5000)]).detail));
ok("and gives the better grade beside it", /A PSA 10 leaves you £112 better off/.test(ask(raw(5000), [tier(10, 20000), tier(9, 7600), tier(8, 5000)]).detail));

/* -- what it refuses to say ------------------------------------------------ */
eq("the engine's own bar for a slab", MIN_SALES, 3);
const two = ask(raw(5000), [tier(10, 50000, 2), tier(9, 6000)]);
eq("two sales of a 10 is no figure", two.rows.map((r) => r.label), ["PSA 9"]);
eq("it's listed as thin, with its count and no price", two.thin, [{ label: "PSA 10", grade: 10, count: 2 }]);
eq("and we say we can't say", said(two), ["Not with a PSA 9.", "A PSA 9 loses you £9.35. We can’t say about a PSA 10."]);
eq("a gap below the winner is owned up to, not stepped over", said(ask(raw(5000), [tier(10, 20000), tier(8, 5000)])),
  ["A PSA 10 pays.", "It leaves you £112 better off. A PSA 8 loses you £18.00. We can’t say about a PSA 9."]);
eq("nothing priced below the winner", said(ask(raw(5000), [tier(10, 20000)])), ["A PSA 10 pays.", "It leaves you £112 better off. We can’t say about anything lower."]);
for (const [why, r, t] of [
  ["no grade with enough sales", raw(5000), [tier(10, 50000, 2), tier(9, 9000, 1)]],
  ["no slabs at all", raw(5000), []],
  ["two raw sales", raw(5000, 2), [tier(10, 50000)]],
  ["no raw price", raw(null, 0), [tier(10, 50000)]],
  ["raw priced on the name alone", rawSide({ pence: 5000, used: 9, viaName: true }), [tier(10, 50000)]]
]) {
  const a = ask(r, t);
  eq(`${why}: can't tell`, [a.headline, a.rows, a.win], ["We can’t tell.", [], null]);
  ok(`${why}: says why`, a.detail.length > 20);
}
eq("the sales it did find are counted out loud", ask(raw(5000), [tier(10, 50000, 2), tier(9, 9000, 1)]).detail,
  "It takes 3 sales at a grade before we’d put a figure on it. We found 2 sales of a PSA 10 and 1 sale of a PSA 9.");
eq("one company's slabs never answer for another's", ask(raw(5000), [tier(10, 50000, 9, "CGC")]).win, null);

// Real, Umbreon VMAX 215/203, 7 December 2026: seven PSA 8s dearer than twenty-three PSA 9s.
const umbreon = [tier(10, 278957, 52), tier(9, 153346, 23), tier(8, 179682, 7)];
eq("a worse grade that sold for more loses its figure", inOrder(umbreon).kept.map((t) => t.grade), [10, 9]);
eq("the thinner of the two goes, even the better grade", inOrder([tier(10, 5000, 3), tier(9, 8000, 30)]).kept.map((t) => t.grade), [9]);
const u = ask(raw(142209, 69), umbreon);
eq("so nobody is told an 8 pays", [u.win.label, u.odd.map((t) => t.label)], ["PSA 9", ["PSA 8"]]);

/* -- costs ----------------------------------------------------------------- */
for (const [typed, want] of [["18", 1800], ["£18.50", 1850], ["0", 0], [".5", 50], ["1,200", 120000], ["", null], ["abc", null], ["1.2.3", null], ["-5", null], ["1.234", null], ["99999", null], [null, null]]) eq(`typed ${JSON.stringify(typed)}`, parseCost(typed), want);
ok("a blank cost is never read as free", /before any postage/.test(costWords({ feePence: 1800 })) && /before the grading/.test(costWords({ postPence: 900 })) && /haven’t said/.test(costWords({})));
eq("both told", costWords({ feePence: 1800, postPence: 950 }), "with grading at £18 and postage at £9.50");
ok("the example names whose price it is and when we read it", EXAMPLE_FEE.who && EXAMPLE_FEE.service && /^\d{4}-\d\d-\d\d$/.test(EXAMPLE_FEE.asOf));
ok("and the file says where", /https:\/\/acegrading\.com\/pricing/.test(read("lib/grading.js")));

const store = {};
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
eq("nothing saved yet", readCosts(), null);
saveCosts({ feePence: 2500, postPence: null });
eq("costs come back, and blank comes back blank", readCosts(), { feePence: 2500, postPence: null });
eq("only the two figures are kept", Object.keys(JSON.parse(store["lc-grading"])), ["feePence", "postPence"]);
for (const junk of ["{", "7", "null", '{"feePence":"<b>","postPence":-4}']) { store["lc-grading"] = junk; const c = readCosts(); ok(`junk ${junk} is dropped`, c === null || (c.feePence === null && c.postPence === null)); }
forgetCosts();
eq("and forgotten", store, {});

/* -- which slabs count, through the real page's own path ------------------- */
const card = { name: "Umbreon VMAX", number: "215/203", set: "Evolving Skies", language: "English" };
const Q = "Umbreon VMAX 215/203 Evolving Skies";
const comp = (title, pounds, i) => ({ title, itemPricePence: pounds * 100, postagePence: 0, condition: "", itemLocation: null, _source: { endedAt: new Date(Date.now() - i * 864e5).toISOString() } });
const comps = [
  ...Array.from({ length: 6 }, (_, i) => comp(Q, 100, i)),
  ...Array.from({ length: 4 }, (_, i) => comp(`PSA 10 ${Q}`, 400, i)),
  comp(`PSA GEM MINT 10 ${Q}`, 400, 5),
  comp(`PSA 10 Japanese ${Q}`, 9000, 1), comp(`PSA 10 ${Q} custom proxy`, 9000, 1), comp(`PSA 10 ${Q} Reverse Holo`, 9000, 1),
  comp("PSA 10 Umbreon VMAX 095/203 Evolving Skies", 9000, 1), comp(`Pristine 10 ${Q}`, 9000, 1),
  ...Array.from({ length: 3 }, (_, i) => comp(`PSA 9 ${Q}`, 110, i))
];
const d = derive(card, Q, { comps, hasNextPage: false }, { comps: [] });
eq("a Japanese, fake, reverse or other card's slab isn't this card's", d.graded.map((g) => [g.label, g.count, g.medianPence]), [["PSA 10", 5, 40000], ["PSA 9", 3, 11000]]);
eq("raw is the price on the page", [d.rawSide.pence, d.rawSide.count], [d.marketPence, d.used]);
eq("the whole way through", said(gradingAnswer({ raw: d.rawSide, tiers: d.graded, company: companiesIn(d.graded)[0].company, feePence: 1800 })), ["You need a PSA 10.", "It leaves you £242 better off. A PSA 9 loses you £9.35."]);
ok("asked about as a slab, the page knows", derive(card, Q, { comps, hasNextPage: false }, { comps: [] }, 90, `PSA 10 ${Q}`).subjectGrade);

/* -- the panel ------------------------------------------------------------- */
const panel = code("app/card/[q]/GradingPanel.js"), lib = code("lib/grading.js"), page = code("app/grading/page.js"), screen = code("app/card/[q]/CardScreen.js");
ok("never shown for a slab", /if \(d\.subjectGrade \|\|[^)]*\)[^;]*return null/.test(panel));
ok("it sits below the price", screen.indexOf("<GradingPanel") > screen.indexOf('className="cd-price"'));
for (const [name, src] of Object.entries({ panel, lib, page })) {
  ok(`${name} makes no request`, !/fetch\(|api\/price|XMLHttp|sendBeacon|use-card/.test(src));
  ok(`${name} types out no fee`, !/13\.5|0\.135|48p|36p|£18|1\.35/.test(src));
  ok(`${name} gives no odds`, !/gem rate|probab|likel|% chance|population/i.test(src));
  ok(`${name} has no em dash`, !src.includes("—"));
}
ok("the panel says it can't tell you the grade, and isn't advice", /can&rsquo;t tell you what grade/.test(panel) && /isn&rsquo;t advice/.test(panel));
ok("the privacy page says what is kept", /What grading costs you\./.test(read("app/privacy/page.js")));

/* -- the list -------------------------------------------------------------- */
const row = (id, top) => ({ id, asOf: `2026-12-${String(10 + (id % 9)).padStart(2, "0")}`, ...boardRow({ raw: raw(5000), tiers: [tier(10, top), tier(9, 5000)] }) });
{
  // One sale at over ten times the grade below isn't a price. Zarude 088's own figures, December 2026.
  const z = [tier(10, 82890, 1), tier(9, 4454, 1), tier(8, 4611, 1), tier(9, 2505, 1, "CGC")];
  eq("one sale miles over the grade below has no price", z.map((t) => loneHigh(t, z)), [true, false, false, false]);
  const lone = (pence, count, rest) => { const t = tier(10, pence, count); return loneHigh(t, [t, ...rest]); };
  eq("two sales, ten times exactly, or nothing below to judge it by all keep theirs", [lone(82890, 2, [tier(9, 4454)]), lone(50000, 1, [tier(9, 5000)]), lone(82890, 1, [])], [false, false, false]);
  ok("the card page asks it", /loneHigh\(g, d\.graded\)/.test(readFileSync(new URL("../apps/public/app/card/[q]/CardScreen.js", import.meta.url), "utf8")));
}
const many = (n) => Array.from({ length: n }, (_, i) => row(i, 20000 + i * 100));
eq("one card short isn't a list", gradingBoard({ grading: many(MIN_BOARD - 1) }).ready, false);
eq("enough is", gradingBoard({ grading: many(MIN_BOARD) }).ready, true);
const b = gradingBoard({ grading: [...many(BOARD_SIZE + 5), row(999, 5000)] });
eq("biggest gap first, capped, and those behind are counted not shown", [b.rows[0].id, b.rows.length, b.behind, b.rows.some((r) => r.id === 999)], [BOARD_SIZE + 4, BOARD_SIZE, 1, false]);
for (const bad of [null, undefined, [], { sets: [] }, { grading: "x" }]) eq(`an answer of ${JSON.stringify(bad)} is an empty list`, [gradingBoard(bad).ready, gradingBoard(bad).rows], [false, []]);
eq("a card nobody can compare isn't on it", boardRow({ raw: raw(5000), tiers: [tier(10, 9000, 2)] }), null);
eq("nor one with too few raw sales", boardRow({ raw: raw(5000, 2), tiers: [tier(10, 90000)] }), null);
// The kept graded sales behind the list (migration 068).
const slab = (grade, uk_pence, uk_used = 6, more = {}) => ({ company: "PSA", grade: String(grade), special: false, first: false, used: uk_used, pence: uk_pence, uk_used, uk_pence, ...more });
eq("only plain UK slabs on three sales or more are grades", ukTiers([slab("10.0", 30000), slab("9.5", 9000, 2), slab(10, 90000, 6, { special: true }), slab(9, 80000, 6, { first: true }), slab(8, 100, 0, { used: 40 })]).map((t) => [t.label, t.count, t.medianPence]), [["PSA 10", 6, 30000]]);
eq("a raw price that worn slabs beat isn't a raw price to use", [rawTooLow(24600, [slab(1, 41600, 0, { used: 7, pence: 41600 })]), rawTooLow(68458, [slab(1, 49500, 0, { used: 6, pence: 49500 })]), rawTooLow(3512, [slab(6, 26100)]), rawTooLow(24600, [slab(8, 270800)]), rawTooLow(24600, [slab(1, 41600, 0, { used: 2, pence: 41600 })])], [true, false, true, false, false]);
const nine = boardRow({ raw: raw(5000), tiers: [tier(10, 40000), tier(9, 20000), tier(8, 12000), tier(7, 5000)] });
eq("the lowest grade that pays is the one that list is about", [nine.low.label, nine.top.label, row(1, 20000).low], ["PSA 8", "PSA 10", null]);
eq("five raw sales before a card is on the list", boardRow({ raw: raw(5000, 4), tiers: [tier(10, 90000)] }), null);
const three = { grading: [...many(MIN_BOARD), { id: 777, asOf: "2026-12-20", ...nine }, { id: 778, asOf: "2026-12-20", ...boardRow({ raw: raw(1500), tiers: [tier(10, 9000)] }) }] };
eq("each list holds only its own, about its own grade", [gradingBoard(three, "nine").rows.map((r) => [r.id, r.at.label]), gradingBoard(three, "cheap").rows.map((r) => r.id), gradingBoard(three, "nonsense").found], [[[777, "PSA 8"]], [778], MIN_BOARD + 2]);
eq("a short list of its own doesn't unmake the page", gradingBoard(three, "nine").ready, true);
const build = readFileSync(join(ROOT, "scripts/build-set-boards.mjs"), "utf8"), flow = readFileSync(join(ROOT, ".github/workflows/track-sold.yml"), "utf8");
ok("the list drops a raw price worn slabs beat, and one a page never leads with", /rawTooLow\(raw\.pence, mine\)/.test(build) && /uk_used >= Math\.max\(BOARD_SALES, MIN_UK_SALES\)/.test(build));
ok("this morning's graded sales are filed before the list is made", flow.indexOf("keep-slabs.mjs") > 0 && flow.indexOf("keep-slabs.mjs") < flow.indexOf("build-set-boards.mjs"));
ok("the page says raw prices include worn copies, in view", /include worn copies, so the real gap is usually smaller/.test(page.slice(page.indexOf("</PageHead>"))));
ok("the page is drawn on the server", !/["']use client/.test(page));
ok("a canonical or a noindex, never both", /ready \? \{ alternates: \{ canonical: "\/grading" \} \} : \{ robots: \{ index: false, follow: true \} \}/.test(page));
ok("the sitemap asks the same function", /gradingBoard\(all\)/.test(read("app/sitemap.js")) && /all = await publishedSums/.test(read("app/sitemap.js")) && /if \(grading\.ready\) staticPages\.push\(\{ url: `\$\{base\}\/grading`/.test(read("app/sitemap.js")));
ok("it's in the market tabs", /\["\/grading", "Worth grading"\]/.test(read("app/market/parts.js")));
ok("it is dated", /longDate\(b\.from\)/.test(page));

if (failed) { console.error(`\ngrading: ${failed} of ${ran} failed`); process.exit(1); }
console.log(`grading: ${ran} cases hold.`);
