/** Last Comp's articles: nothing goes up unread, unsigned or early, and what each one may say. */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ALL, articlesAbout, findArticle, inline, isLive, linksOf, listArticles, textsOf } from "../apps/public/lib/articles/index.js";
import { pageKind } from "../apps/public/lib/page-counts.js";
import { ukDay } from "../apps/public/lib/upcoming.js";

const at = (iso) => Date.parse(iso), base = { ...ALL[0], slug: "a", date: "2027-01-05", by: "A Writer", approved: "A Reader" };
const live = (over, when) => isLive({ ...base, ...over }, at(when));
assert.ok(live({}, "2027-01-05T09:00:00Z"));
assert.ok(!live({}, "2027-01-04T23:59:00Z"), "not before its day");
assert.ok(live({ date: "2027-07-05" }, "2027-07-04T23:30:00Z"), "its day is the UK's day");
for (const missing of [{ by: null }, { approved: null }, { by: "", approved: "" }]) assert.ok(!live(missing, "2027-06-01T00:00:00Z"), "no name, or nobody read it: never live");
const now = at("2027-02-01T12:00:00Z"), from = [base, { ...base, slug: "b", date: "2027-01-12" }, { ...base, slug: "draft", approved: null }];
assert.deepEqual(listArticles({ now, from }).map((a) => a.slug), ["b", "a"], "newest first, no drafts");
assert.equal(findArticle("draft", { now, from }), null);
assert.ok(findArticle("draft", { now, from, drafts: true }));
const about = (what) => articlesAbout(what, { now, from: [base] }).length;
assert.equal(about({ q: "Flareon 19 Jungle" }), 1); assert.equal(about({ q: "Flareon 1 Jungle" }), 0); assert.equal(about({ set: "Jungle" }), 1); assert.equal(about({}), 0);
assert.equal(articlesAbout({ set: "Jungle" }, { now, from: [{ ...base, approved: null }] }).length, 0, "a card page never links to a draft");
assert.deepEqual(inline("a **b** [c](/d)."), [{ text: "a " }, { text: "b", bold: true }, { text: " " }, { text: "c", href: "/d" }, { text: "." }]);
assert.deepEqual(pageKind("/articles/x"), { kind: "articles", key: "" }, "counted as a kind, never which one: the privacy page says so");

assert.equal(new Set(ALL.map((a) => a.slug)).size, ALL.length);
for (const a of ALL) {
  const why = (m) => `${a.slug}: ${m}`, words = textsOf(a).join("\n");
  assert.match(a.slug, /^[a-z0-9-]+$/); assert.match(a.date, /^\d{4}-\d\d-\d\d$/);
  assert.ok(a.pricesFrom <= a.date && a.pricesFrom <= ukDay(), why("prices are read before it goes up"));
  assert.ok(a.standfirst.length <= 160, why("the line under the title is Google's description too"));
  for (const href of linksOf(a)) assert.match(href, /^\/[a-z]/, why(`${href}: articles link to our own pages, and never to eBay`));
  assert.doesNotMatch(words, /—|dearest|all[- ]time|guarantee|will (?:rise|go up|double)/i, why("words we don't use"));
  assert.match(a.notes.join(" "), /eBay/, why("says where its prices come from"));
  for (const b of a.body) if (b.table) for (const r of b.table.rows) assert.equal(r.length, b.table.head.length, why(`${r[0]}: a cell is missing`));
  for (const c of a.corrections) assert.ok(c.date >= a.date && c.says);
}

const src = (p) => readFileSync(new URL(`../apps/public/${p}`, import.meta.url), "utf8");
for (const p of ["app/sitemap.js", "app/page.js", "app/card/[q]/page.js", "app/set/[slug]/page.js"]) assert.doesNotMatch(src(p), /drafts|articles.*\bALL\b/, `${p} only knows about live articles`);
for (const p of ["app/articles/page.js", "app/articles/[slug]/page.js", "app/articles/[slug]/share.png/route.js"]) {
  assert.match(src(p), /drafts: await signedIn\(\)/, `${p}: a draft needs the Studio's password`);
  assert.doesNotMatch(src(p) + src("app/articles/parts.js"), /api\/price|serverCard|soldcomps/i, `${p} spends no lookup`);
}
assert.match(src("app/studio/page.js"), /listArticles\(\{ drafts: true \}\)/, "the Studio lists drafts, or nobody can find one to read");
assert.ok(!existsSync(new URL("../docs/articles", import.meta.url)), "one copy of an article, the one the page reads");
console.log(`articles: ${ALL.length} written, ${ALL.filter((a) => isLive(a)).length} live. Named, read by a person and on its day, or nobody sees it.`);
