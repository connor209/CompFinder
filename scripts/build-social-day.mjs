/**
 * Today's Last Comp posts: picks the cards off the sales we keep, draws the
 * pictures, writes the captions and saves the day (migration 058).
 *
 *   node scripts/build-social-day.mjs --dry-run            # pick and print; draws and saves nothing
 *   node scripts/build-social-day.mjs --out posts          # and draw them, and save the day
 *   node scripts/build-social-day.mjs --day 2026-12-30     # another day
 *   node scripts/build-social-day.mjs --only quiz --out posts  # draw one saved post again (comp, quiz or guess), same card and figures
 *
 * Spends no SoldComps requests: `track-sold.mjs --social`, run just before it,
 * looks up tonight's set. Nothing is posted from here. A post that can't be
 * trusted is held with its reason, never filled in with something close.
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { allowedPicture } from "../apps/public/lib/studio/pictures.js";
import { CONFIG } from "../tools/social/config.mjs";
import { addDays, chase, facts, londonDay, pickDay, redraw, rotation, topFive } from "../tools/social/pick.mjs";
import { CLEAN_VIDEO, GUESS_VIDEO, makeVideo } from "../tools/social/video.mjs";
import { daySet } from "../tools/social/templates.mjs";
import { explainerSet, nextExplainer } from "../tools/social/explainers.mjs";
import { ALTS, CAPTIONS } from "../tools/social/words.mjs";
import { setSize } from "./lib/image-sources.mjs";
import { chunks, makeRest, pool } from "./lib/rest.mjs";

const args = process.argv.slice(2), dry = args.includes("--dry-run"), argOf = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const day = argOf("--day") || londonDay(Date.now()), out = argOf("--out") || "tools/social/out", only = argOf("--only");
if (!/^\d{4}-\d\d-\d\d$/.test(day)) { console.error("--day wants a date like 2026-12-30."); process.exit(1); }
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required."); process.exit(1); }
const { call, keyset, upsert } = makeRest(url, key);

let history = [], canSave = true;
try { history = await call(`social_days?select=day,payload&day=lte.${day}&order=day.desc&limit=120`); }
catch (err) {
  if (!err.missing) throw err;
  canSave = false;
  console.log("::warning::social_days doesn't exist yet: run supabase/migrations/058_social_days.sql in Supabase. The day can't be saved, so tomorrow won't have an answer to today's question.");
}
// A question that never went out has no answer to give.
const asked = await call(`social_posts?select=status,results&slot=eq.quiz&day=eq.${addDays(day, -1)}`).then(([r]) => !r || r.status === "posted" || Object.keys(r.results || {}).length > 0).catch((err) => { if (!err.missing) throw err; return true; });
const items = (await keyset("post_items", "id,q,name,number,set_name,set_slug,rarity,image,released,pence", "kind=eq.card&lang=eq.en&pence=gte.100&q=not.is.null", "id")).map((r) => ({ ...r, id: Number(r.id) }));
const looks = (await keyset("sold_cards", "id,looked_at", `looked_at=gte.${addDays(day, -2)}`, "id")).map((r) => ({ ...r, id: Number(r.id) }));

/** Every row for some cards. In a total order, and until a page comes back empty, so none is missed or read twice. */
async function salesFor(ids) {
  const rows = [];
  for (;;) {
    const page = await call(`sold_sales?select=card_id,item_id,sold_on,pence,uk&card_id=in.(${ids.join(",")})&uk=is.true&sold_on=gte.${addDays(day, -92)}&order=card_id.asc,sold_on.asc,item_id.asc&limit=1000&offset=${rows.length}`);
    if (!page.length) return rows;
    rows.push(...page);
  }
}
const sales = (await pool(chunks(looks.map((l) => l.id), 60), 4, salesFor)).flat().map((s) => ({ ...s, card_id: Number(s.card_id) }));
/** Graded sales of the same cards. Migration 068; without it there is no Raw, 9 or 10 and another post takes its time. */
async function slabsFor(ids) {
  const rows = [];
  for (;;) {
    const page = await call(`slab_sales?select=card_id,printing,item_id,sold_on,company,grade,special,first,pence,uk&card_id=in.(${ids.join(",")})&uk=is.true&company=eq.PSA&grade=in.(9,10)&printing=eq.plain&sold_on=gte.${addDays(day, -CONFIG.gradedDays - 1)}&order=card_id.asc,printing.asc,item_id.asc,sold_on.asc&limit=1000&offset=${rows.length}`);
    if (!page.length) return rows;
    rows.push(...page);
  }
}
const slabs = only ? [] : (await pool(chunks(looks.map((l) => l.id), 60), 4, slabsFor).catch((err) => { if (!err.missing) throw err; return []; })).flat().map((s) => ({ ...s, card_id: Number(s.card_id) }));
console.log(`${day}: ${items.length} cards, ${looks.length} looked up lately, ${sales.length} UK sales, ${history.length} days saved`);
if (dry) {
  // The Top 5 rests on lookups the night does first, so say which sets those are and whether what we already hold would stop them.
  const next = rotation(items, history, day).slice(0, 6).map((set) => ({ set, cards: chase(items, set.slug) })), ids = next.flatMap((n) => n.cards.map((c) => c.id));
  const had = new Map((await call(`sold_cards?select=id,looked_at&id=in.(${ids.join(",")})`)).map((r) => [Number(r.id), r]));
  const sold = Map.groupBy((await pool(chunks(ids, 60), 4, salesFor)).flat(), (s) => Number(s.card_id));
  for (const { set, cards } of next) {
    const r = topFive(set, cards.map((c) => facts(c, had.get(c.id), sold.get(c.id) || [], addDays(day, -1))), 0, CONFIG);
    console.log(`next in turn: ${set.name}, ${cards.filter((c) => had.get(c.id)?.looked_at).length} of ${cards.length} ever looked up. ${r.why ? `Held on what we have: ${r.why}` : `Would do: ${r.top.cards.map((c) => `${c.name} ${c.number}`).join(", ")}`}`);
  }
}

/** The picture itself, so what is drawn is what was checked. Null when it can't be had. */
const pictures = new Map();
async function picture(src) {
  if (pictures.has(src)) return pictures.get(src);
  let data = null;
  const from = allowedPicture(src) && src.replace(/(assets\.tcgdex\.net\/.*)\/(?:low|high)\.\w+$/, "$1/high.png").replace(/(tcgplayer.*)_(?:200w|400w)\.jpg$/, "$1_in_1000x1000.jpg");
  for (let i = 0; from && !data && i < 3; i++) {
    try {
      const res = await fetch(from, { signal: AbortSignal.timeout(20000) }), type = (res.headers.get("content-type") || "").split(";")[0];
      if (res.ok && /^image\/(png|jpeg|webp)$/.test(type)) data = `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
      else if (res.status === 404 || res.status === 403) break;
    } catch { /* another go */ }
  }
  pictures.set(src, data);
  return data;
}
const cardsOn = (d) => [d.comp, ...(d.top?.cards || []), ...(d.moves?.up || []), ...(d.moves?.down || []), d.grades, ...(d.budget?.cards || []), ...(d.pair?.cards || []), d.guess, d.quiz, d.answer].filter(Boolean);

// A card whose picture won't load has a reason against it like any other, so the day is picked again without it.
const noPicture = new Set();
let picked;
if (only) {
  const r = redraw(history.find((h) => h.day === day)?.payload, only, sales);
  if (r.why) { console.error(`Not drawn again: ${r.why}.`); process.exit(1); }
  picked = r.day; canSave = false;
  if (!(await picture(picked[only].image))) { console.error("Not drawn again: its picture won't load."); process.exit(1); }
}
for (let go = 0; !only; go++) {
  picked = pickDay({ day, items, looks, sales, slabs, history, asked, noPicture });
  const bad = (await pool(cardsOn(picked), 4, async (c) => ((await picture(c.image)) ? null : c.id))).filter(Boolean).filter((id) => !noPicture.has(id));
  if (!bad.length) break;
  if (go === 8) { console.log("::error::Too many pictures won't load. Is the picture site down?"); process.exit(1); }
  bad.forEach((id) => noPicture.add(id));
}
if (picked.answer && !pictures.get(picked.answer.image)) { picked.answer = null; picked.held.answer = "its picture won't load"; delete picked.captions.answer; }

/** "155/131" where the set's own size is known. A number on its own is right too, so a failure costs nothing. */
const sizes = new Map();
async function withTotal(c) {
  const set = /assets\.tcgdex\.net\/en\/[^/]+\/([^/]+)\//.exec(c.image)?.[1];
  if (!set || !/^\d+$/.test(c.number || "")) return c;
  if (!sizes.has(set)) sizes.set(set, await setSize(set));
  const n = sizes.get(set);
  return n ? { ...c, number: `${c.number}/${String(n).padStart(c.number.length, "0")}` } : c;
}
/** The same day with `f` done to every card on it. */
const each = async (d, f) => {
  const one = (c) => (c ? f(c) : null), many = async (cs) => { const r = []; for (const c of cs) r.push(await f(c)); return r; };
  return { ...d, comp: await one(d.comp), guess: await one(d.guess), quiz: await one(d.quiz), answer: await one(d.answer), top: d.top && { ...d.top, cards: await many(d.top.cards) }, moves: d.moves && { ...d.moves, up: await many(d.moves.up), down: await many(d.moves.down) },
    grades: await one(d.grades), budget: d.budget && { ...d.budget, cards: await many(d.budget.cards) }, pair: d.pair && { ...d.pair, cards: await many(d.pair.cards) } };
};
if (!picked.top && !only) picked.held.video = "there is no Top 5 today to make it from";
picked = await each(picked, withTotal);
if (!only) for (const [k, v] of [["comp", picked.comp], ["guess", picked.guess], ["movers", picked.moves], ["grades", picked.grades], ["budget", picked.budget], ["pair", picked.pair]]) if (v) picked.captions[k] = CAPTIONS[k](v);
// Saved with the day, for the job that posts. One drawn again is the same card and figures, so its old ones still fit.
if (!only) picked.alts = Object.fromEntries([["comp", picked.comp], ["top", picked.top], ["movers", picked.moves], ["grades", picked.grades], ["budget", picked.budget], ["pair", picked.pair]].filter(([, v]) => v).map(([k, v]) => [k, ALTS[k](v)]));

if (!only) {
  const e = nextExplainer({ day, history, rows: await call(`social_posts?select=day,status,results&slot=eq.explainer&day=lt.${day}`).catch((err) => { if (!err.missing) throw err; return []; }) });
  // By id, so the day it went out on says which one it was.
  if (e) { picked.explainer = e.id; picked.captions.explainer = e.caption; picked.alts.explainer = ALTS.explainer(e); }
}

const pic = await each(picked, async (c) => ({ ...c, image: pictures.get(c.image) }));
if (!dry) {
  // An earlier run's files, by name: --out could be anywhere.
  if (existsSync(out)) readdirSync(out).filter((f) => /^[1-7]-[\w-]+\.(png|mp4)$/.test(f)).forEach((f) => rmSync(join(out, f)));
  const { render } = await import("../tools/social/render.mjs");
  const { made, held } = await render([...daySet(pic), ...(picked.explainer ? explainerSet(picked.explainer) : [])], out);
  // The one already waiting is better than none.
  if (only && held.length) { console.error(`Not drawn again: ${held[0].why.join("; ")}.`); process.exit(1); }
  // One bad picture holds its whole post: half a carousel isn't one.
  const slotOf = (name) => ({ 1: "comp", 2: "top", 3: name.slice(2), 4: "video", 6: "guess", 7: "explainer" })[name[0]] || (name.endsWith("answer") ? "answer" : "quiz");
  for (const h of held) {
    const slot = slotOf(h.name);
    picked.held[slot] = `${h.name}: ${h.why.join("; ")}`; delete picked.captions[slot];
    picked[slot === "movers" ? "moves" : slot] = null;
  }
  const drawn = made.filter((f) => !picked.held[slotOf(basename(f, ".png"))] || (rmSync(f), false));
  mkdirSync(out, { recursive: true });
  if (picked.top && !picked.held.video) { const v = [CLEAN_VIDEO, undefined].map((which) => makeVideo(out, which)).sort((a, b) => !!b.why - !!a.why)[0]; if (v.why) picked.held.video = v.why; else picked.captions.video = picked.captions.top; }
  if (picked.held.video) drawn.filter((f) => slotOf(basename(f)) === "video").forEach((f) => rmSync(f, { force: true }));
  if (picked.guess) { const v = makeVideo(out, GUESS_VIDEO); if (v.why) { picked.held.guess = v.why; picked.guess = null; delete picked.captions.guess; } }
  if (picked.held.guess) drawn.filter((f) => slotOf(basename(f)) === "guess").forEach((f) => rmSync(f, { force: true }));
  writeFileSync(join(out, "captions.txt"), Object.entries(picked.captions).map(([k, v]) => `${k.toUpperCase()}\n${v}\n`).join("\n"));
  writeFileSync(join(out, "day.json"), JSON.stringify(picked, null, 1));
  console.log(`${readdirSync(out).filter((f) => /\.(png|mp4)$/.test(f)).length} files in ${out}`);
  if (canSave) { await upsert("social_days", [{ day, payload: picked, made_at: new Date().toISOString() }], "day"); console.log("saved"); }
}

const pounds = (p) => `£${(p / 100).toFixed(2)}`, NAMES = { comp: "Comp of the Day", top: "Top 5", ...Object.fromEntries([["movers", "Movers", picked.moves], ["grades", "Raw, 9 or 10", picked.grades], ["budget", "What it buys", picked.budget], ["pair", "This or that", picked.pair]].filter(([k, , v]) => v || picked.held[k]).map(([k, n]) => [k, n])), video: "Top 5 video", guess: "Guess the price", quiz: "Higher or Lower", answer: "Yesterday's answer", ...(picked.explainer || picked.held.explainer ? { explainer: "Explainer" } : {}) };
const lines = [`# Posts for ${day}`, ""];
for (const [k, name] of Object.entries(NAMES)) if (!only || k === only) lines.push(picked.held[k] ? `- **${name}: HELD.** ${picked.held[k]}` : `- **${name} (${CONFIG.at[k === "answer" ? "comp" : k]}):** ${picked.captions[k] || "not made on a dry run"}`);
if (picked.top) lines.push("", `Top 5: ${picked.top.cards.map((c) => `${c.name} ${c.number} ${pounds(c.medianPence)} (${c.sales} sales)`).join(", ")}`);
if (picked.guess) lines.push("", `Guess the price: the answer is ${"ABC"[picked.guess.right]}, ${pounds(picked.guess.medianPence)}, off ${picked.guess.sales} sales from ${pounds(picked.guess.loPence)} to ${pounds(picked.guess.hiPence)}`);
if (picked.moves) lines.push("", `Movers: ${[...picked.moves.up, ...picked.moves.down].map((c) => `${c.name} ${c.number} ${pounds(c.wasPence)} to ${pounds(c.nowPence)}`).join(", ")}`);
if (picked.passedOver.length) lines.push("", ...picked.passedOver.map((w) => `Passed over: ${w}`));
console.log(lines.join("\n"));
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
