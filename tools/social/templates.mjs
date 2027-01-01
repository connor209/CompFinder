/**
 * The daily posts as HTML, drawn to the Last Comp social media kit.
 *
 * Pure: data in, HTML out. Every figure is a finished string's worth of real
 * data or it is a placeholder, and render.mjs refuses to draw a placeholder
 * unless it was asked for one. Money comes in as pence; nothing here works a
 * price out.
 *
 * A card is { name, set, number, image, medianPence, sales, lastPence, lastDate }.
 * `image` is a data: URI. A missing value is drawn as its placeholder.
 */
import { readFileSync } from "node:fs";

const asset = (f) => readFileSync(new URL(`./assets/${f}`, import.meta.url));
const uri = (f, type) => `data:${type};base64,${asset(f).toString("base64")}`;
const LOGO = { light: uri("lastcomp-wordmark-black.svg", "image/svg+xml"), dark: uri("lastcomp-wordmark-white.svg", "image/svg+xml") };
const face = (f, range) => `@font-face{font-family:"Schibsted Grotesk";font-weight:400 900;src:url(${uri(f, "font/woff2")}) format("woff2");unicode-range:${range}}`;
const FONT = face("schibsted-grotesk-latin-ext-wght-normal.woff2", "U+0100-02BA,U+1E00-1E9F,U+20A0-20AB,U+20AD-20C0")
  + face("schibsted-grotesk-latin-wght-normal.woff2", "U+0000-00FF,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212");

export const POST = [1080, 1350], TALL = [1080, 1920];

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** £1,234.50, always with pence. No price is a placeholder, never a zero that reads as one. */
export const gbp = (p) => (Number.isFinite(p) && p > 0 ? `£${(p / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ",")}` : "£00.00");
/** "6 Dec" from 2026-12-06. */
export const day = (d) => (/^\d{4}-\d\d-\d\d/.test(d || "") ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d.slice(0, 10)}T12:00:00Z`)) : "[date]");
/** A move, with its triangle and its sign. `pct` is a fraction. */
export const move = (pct) => (Number.isFinite(pct) && Math.round(pct * 100) !== 0 ? `${pct > 0 ? "▲ +" : "▼ -"}${Math.abs(Math.round(pct * 100))}%` : "▲ +00%");
const name = (c) => esc(c.name || "[Card name]"), setOf = (c) => esc(c.set || "[Set name]"), num = (c) => esc(c.number || "[000/000]");
const count = (n) => (Number.isInteger(n) && n > 0 ? String(n) : "[00]");

const CSS = `${FONT}
*{box-sizing:border-box;margin:0}
body{width:var(--w);height:var(--h)}
.a{width:var(--w);height:var(--h);position:relative;overflow:hidden;background:var(--paper);color:var(--ink);font:500 26px/1.25 "Schibsted Grotesk";display:flex;flex-direction:column}
.light{--paper:#FFFFFF;--ink:#14161A;--muted:#5C626C;--soft:#F1F2F4;--hair:#E3E5E8;--bar:#D3D6DB;--up:#0B7A43;--down:#C22B1F}
.dark{--paper:#14161A;--ink:#FFFFFF;--muted:#A3A9B2;--soft:#23262C;--hair:#33373E;--bar:#3E434B;--up:#3CCB7F;--down:#FF6B61}
.post{padding:52px 48px 44px}.tall{padding:270px 80px 270px}
/* TikTok, Reels and Shorts put their buttons down the right and their words along the bottom, and Instagram's feed crops a Reel to 4:5, which takes 285 off the top. */
.reel{padding:295px 140px 400px 80px}
header{display:flex;justify-content:space-between;align-items:center;flex:none}
header img{height:55px;width:auto;display:block}.tall header img{height:72px}
.label{font-weight:700;font-size:20px;letter-spacing:.07em;text-transform:uppercase;color:var(--muted)}
.tall .label{font-size:26px}
h1,h2{font-weight:800;letter-spacing:-.035em;line-height:1}
h2{line-height:1.02}
.box{background:var(--ink);color:var(--paper);display:inline-block;line-height:1;padding:.03em .14em .07em;white-space:nowrap}
.muted{color:var(--muted)}.big{font-weight:900;letter-spacing:-.05em;line-height:1;white-space:nowrap}
.scan{border-radius:6px;display:block;object-fit:cover;flex:none}
.noscan{background:var(--soft);color:var(--muted);display:flex;align-items:center;justify-content:center;font-size:22px;flex:none}
footer{border-top:2px solid var(--hair);padding-top:26px;margin-top:auto;flex:none;display:flex;justify-content:space-between}
.up{color:var(--up)}.down{color:var(--down)}
.strip{display:flex;align-items:flex-end;position:relative;border-bottom:3px solid var(--ink)}
.strip i{display:block;flex:1;background:var(--bar);position:relative}
.strip i.last{background:var(--ink)}
.strip b{position:absolute;right:0;bottom:calc(100% + 12px);font-weight:800;font-size:34px;line-height:1;letter-spacing:-.02em;font-style:normal;white-space:nowrap}
.prev{margin:auto 0;padding:14px 0}.prev .label{font-size:.72em;padding-bottom:8px}.prev p+p{display:flex;justify-content:space-between;border-top:2px solid var(--hair);padding:.2em 0}.prev b{font-weight:800;letter-spacing:-.02em}
.stats{display:flex;border-top:2px solid var(--hair)}.stats>div{flex:1;padding-top:20px}
.stats .label{font-size:16px}.stats strong{display:block;margin-top:6px;font-weight:800;font-size:36px;letter-spacing:-.02em;white-space:nowrap}
`;

/** One finished page. `fit` elements are shrunk to their box by render.mjs. */
function page([w, h], theme, body) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><style>:root{--w:${w}px;--h:${h}px}${CSS}</style><body><div class="a ${h > 1400 ? "tall" : "post"} ${theme}">${body}</div></body></html>`;
}
const head = (theme, label) => `<header><img src="${LOGO[theme]}" alt="Last Comp"><p class="label">${label}</p></header>`;
const foot = (right = "") => `<footer><p>Check any card at <b>lastcomp.co.uk</b></p><p class="muted">${right}</p></footer>`;
const scan = (c, w, style = "") => (c.image
  ? `<img class="scan" src="${esc(c.image)}" alt="" style="width:${w}px;height:${Math.round(w * 88 / 63)}px;${style}">`
  : `<div class="noscan" style="width:${w}px;height:${Math.round(w * 88 / 63)}px;${style}">Card scan</div>`);
/** Text that must stay inside `max` lines: render.mjs steps the size down until it does. */
const fit = (tag, text, size, max, style = "") => `<${tag} data-fit="${max}" style="font-size:${size}px;${style}">${text}</${tag}>`;

/** Placeholder bars, used only when there are no sales to draw. The kit's own. */
const BLANK = [42, 55, 48, 50, 58, 52, 61, 46, 57, 63, 60].map((v) => ({ pence: v }));

/**
 * The comp strip: the sales we counted, oldest first, the last one black. A
 * sale marked `junk` is never drawn (decided 2026-12-27: slashed bars had to
 * be explained). With nothing counted it is marked blank, which holds the post.
 */
export function strip(sales, height, { price = true } = {}) {
  const counted = (sales || []).filter((s) => !s.junk && s.pence > 0), blank = !counted.length;
  const real = blank ? BLANK : counted;
  const top = Math.max(...real.map((s) => s.pence)) * (price ? 1.5 : 1);
  const bars = real.map((s, i) => {
    const h = Math.max(4, (s.pence / top) * 100).toFixed(1);
    return i === real.length - 1 ? `<i class="last" style="height:${h}%">${price ? `<b>${gbp(blank ? 0 : s.pence)}</b>` : ""}</i>` : `<i style="height:${h}%"></i>`;
  });
  return `<div class="strip${blank ? " nosales" : ""}" style="height:${height}px;gap:${Math.round(984 / real.length / 4)}px">${bars.join("")}</div>`;
}

/** The three counted sales before the last one, dated, oldest first so they run down into it. One without a date holds the post. */
export function previous(sales, size) {
  const rows = (sales || []).filter((s) => !s.junk && s.pence > 0).slice(-4, -1);
  return `<div class="prev" style="font-size:${size}px"><p class="label">Previous sales</p>${rows.map((s) => `<p><span class="muted">${day(s.on)}</span><b>${gbp(s.pence)}</b></p>`).join("")}</div>`;
}

/* Slot 1 */
export function compOfTheDay(c) {
  return page(POST, "light", `${head("light", "Comp of the day")}
<div style="display:flex;gap:40px;margin-top:52px">${scan(c, 400)}
<div style="flex:1;min-width:0;display:flex;flex-direction:column">
${fit("h2", name(c), 58, 2)}<p class="muted" style="font-size:24px;margin-top:12px">${setOf(c)} · ${num(c)}</p>
${previous(c.strip, 26)}
<p class="label" style="color:var(--ink)">Last comp</p>
${fit("p", gbp(c.lastPence), 136, 1, "font-weight:900;letter-spacing:-.05em;line-height:1;margin:4px 0 0 -5px;white-space:nowrap")}
<p class="muted" style="font-size:24px;margin-top:14px">Sold ${day(c.lastDate)} on eBay UK, raw card</p>
</div></div>
<div style="margin-top:40px">${strip(c.strip, 270, { price: false })}</div>
<p class="muted" style="font-size:20px;margin:14px 0 40px">Each bar is a sale. Black is the last comp.</p>
<div class="stats"><div><p class="label">30-day median</p><strong>${gbp(c.medianPence)}</strong></div>
<div><p class="label">30-day range</p><strong>${c.loPence ? `${gbp(c.loPence)} to ${gbp(c.hiPence)}` : "£00.00 to £00.00"}</strong></div>
<div style="flex:.62"><p class="label">Sales counted</p><strong>${count(c.sales)}</strong></div></div>
${foot("eBay UK sold, last 30 days")}`);
}

/* Slot 2: a cover and five cards, counting down to number 1 */
export function topCover({ set, cards, asOf }) {
  const by = [...cards].reverse(); // 5, 4, 3, 2, and 1 kept back
  return page(POST, "dark", `${head("dark", "Set check")}
<div style="margin-top:64px">${fit("h1", `${esc(set || "[Set name]")}.<br>The <span class="box">top 5.</span>`, 124, 3)}</div>
<p style="font-size:32px;margin-top:30px" class="muted">The five most expensive cards, by what they really sell for.</p>
<div style="position:relative;height:510px;margin-top:auto;margin-bottom:44px">${by.map((c, i) => i < 4
    ? scan(c, 365, `position:absolute;left:${i * 155}px;top:0`)
    : `<div style="position:absolute;left:${i * 155}px;top:0;width:365px;height:510px;background:var(--ink);color:var(--paper);display:flex;flex-direction:column;align-items:center;justify-content:center"><p class="label" style="color:inherit;font-size:24px">Number</p><p class="big" style="font-size:300px">1</p></div>`).join("")}</div>
<footer><p>Swipe to count down</p><p class="muted">eBay UK sold, 30 days to ${day(asOf)}</p></footer>`);
}
export function topCard(c, rank, { asOf } = {}) {
  return page(POST, "light", `${head("light", `${setOf(c)} top 5`)}
<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-top:44px">
<p class="big" style="font-size:260px;line-height:.8;margin-left:-10px">${rank}</p>${scan(c, 570)}</div>
<div style="margin-top:36px;display:flex;justify-content:space-between;align-items:flex-end;gap:36px">
<div style="flex:1;min-width:0">${fit("h2", name(c), 58, 2)}<p class="muted" style="margin-top:12px">${num(c)}${c.rarity ? ` · ${esc(c.rarity)}` : ""}</p></div>
<div style="text-align:right;flex:none"><p class="label">30-day median</p><p class="big" style="font-size:112px;margin-top:4px">${gbp(c.medianPence)}</p></div></div>
<footer><p>${count(c.sales)} sales counted</p><p class="muted">eBay UK sold, 30 days to ${day(asOf)}</p></footer>`);
}

/* Slot 3 */
export function movers({ up, down, asOf }) {
  const row = (c, dir, last) => `<div style="display:flex;gap:22px;padding:22px 0;${last ? "" : "border-bottom:2px solid var(--hair);"}height:262px">${scan(c, 156)}
<div style="flex:1;min-width:0;display:flex;flex-direction:column">${fit("p", name(c), 29, 2, "font-weight:700;line-height:1.1")}<p class="muted" style="font-size:19px;margin-top:6px">${num(c)}</p>
<p class="${dir}" style="font-weight:800;font-size:46px;letter-spacing:-.03em;margin-top:auto;white-space:nowrap">${c.pct == null ? (dir === "up" ? "▲ +00%" : "▼ -00%") : move(c.pct)}</p>
<p class="muted" style="font-size:20px;white-space:nowrap">${gbp(c.wasPence)} to <b style="color:var(--ink)">${gbp(c.nowPence)}</b></p></div></div>`;
  const col = (title, rows, dir) => `<div style="flex:1;min-width:0"><p class="label" style="color:var(--ink);font-size:22px;padding-bottom:12px;border-bottom:3px solid var(--ink)">${title}</p>${rows.map((c, i) => row(c, dir, i === rows.length - 1)).join("")}</div>`;
  return page(POST, "light", `${head("light", "Movers")}
<h1 style="font-size:104px;margin-top:50px">Last week's <span class="box">movers.</span></h1>
<div style="display:flex;gap:44px;margin-top:44px">${col("Up most", up, "up")}${col("Down most", down, "down")}</div>
<footer><p>Check any card at <b>lastcomp.co.uk</b></p><p class="muted" style="font-size:22px">eBay UK sold median, 7 days to ${day(asOf)} v the 7 before</p></footer>`);
}

/* Slot 3 on other days */
export function rawNineTen({ nine, ten, asOf, ...c }) {
  const row = (label, p, n, days, last) => `<div style="flex:1;display:flex;flex-direction:column;justify-content:center;${last ? "" : "border-bottom:2px solid var(--hair)"}"><p class="label" style="color:var(--ink);font-size:24px">${label}</p>
${fit("p", gbp(p), last ? 116 : 84, 1, "font-weight:900;letter-spacing:-.05em;line-height:1;margin:8px 0 0 -4px;white-space:nowrap")}<p class="muted" style="font-size:20px;margin-top:8px">${count(n)} sales in ${days} days</p></div>`;
  return page(POST, "light", `${head("light", "Raw or graded")}
<h1 style="font-size:128px;margin-top:50px">Raw, 9 <span class="box">or 10?</span></h1>
<div style="display:flex;gap:48px;margin-top:50px;flex:1;min-height:0;margin-bottom:36px"><div style="width:500px;flex:none">${scan(c, 500)}${fit("h2", name(c), 46, 2, "margin-top:26px")}<p class="muted" style="font-size:24px;margin-top:10px">${setOf(c)} · ${num(c)}</p></div>
<div style="flex:1;min-width:0;display:flex;flex-direction:column;border-top:4px solid var(--ink)">${row("Raw", c.medianPence, c.sales, 30)}${row("PSA 9", nine?.pence, nine?.sales, 90)}${row("PSA 10", ten?.pence, ten?.sales, 90, true)}</div></div>
<footer><p>Before grading costs and fees</p><p class="muted">eBay UK sold median, to ${day(asOf)}</p></footer>`);
}
const whole = (p) => (Number.isInteger(p / 100) && p > 0 ? `£${p / 100}` : "£00.00");
export function whatItBuys({ budgetPence, totalPence, cards, asOf }) {
  return page(POST, "light", `${head("light", "Budget")}
<h1 style="font-size:124px;margin-top:46px;white-space:nowrap">What <span class="box">${whole(budgetPence)}</span> buys</h1>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:28px 40px;margin-top:44px">${cards.map((c) => `<div style="display:flex;gap:22px;height:350px;min-width:0;border-top:3px solid var(--ink);padding-top:22px">${scan(c, 234)}
<div style="flex:1;min-width:0;display:flex;flex-direction:column">${fit("p", name(c), 30, 3, "font-weight:700;line-height:1.1")}${fit("p", `${setOf(c)}<br>${num(c)}`, 19, 3, "color:var(--muted);margin-top:8px")}${fit("p", gbp(c.medianPence), 52, 1, "font-weight:900;letter-spacing:-.04em;line-height:1;margin-top:auto;white-space:nowrap")}</div></div>`).join("")}</div>
<div style="margin:auto 0;display:flex;justify-content:space-between;align-items:baseline"><p style="font-size:34px;font-weight:700">All ${count(cards.length)}, postage included</p><p class="big" style="font-size:84px">${gbp(totalPence)}</p></div>
<footer><p>Check any card at <b>lastcomp.co.uk</b></p><p class="muted" style="font-size:22px">eBay UK sold median, 30 days to ${day(asOf)}</p></footer>`);
}
export function thisOrThat({ cards, asOf }) {
  return page(POST, "dark", `${head("dark", "You pick")}
<h1 style="font-size:136px;margin-top:50px;white-space:nowrap">This <span class="box">or that?</span></h1>
<div style="display:flex;gap:44px;margin-top:56px">${cards.map((c, i) => `<div style="flex:1;min-width:0">${scan(c, 470)}<div style="display:flex;gap:20px;align-items:flex-start;margin-top:26px"><p class="big" style="font-size:96px;line-height:.85">${"AB"[i]}</p><div style="flex:1;min-width:0">${fit("h2", name(c), 38, 2)}${fit("p", `${setOf(c)} · ${num(c)}`, 21, 2, "color:var(--muted);margin-top:8px")}</div></div>
${fit("p", gbp(c.medianPence), 84, 1, "font-weight:900;letter-spacing:-.05em;line-height:1;margin:20px 0 0 -4px;white-space:nowrap")}</div>`).join("")}</div>
<footer><p>Same money. Which one?</p><p class="muted">eBay UK sold median, 30 days to ${day(asOf)}</p></footer>`);
}

/* Slot 4: the frames the countdown video is made of */
/** `clean` has no logo and no address: TikTok refuses both, and can close the account for it. */
export function videoIntro({ set, asOf }, { clean = false } = {}) {
  return page(TALL, "dark reel", `${clean ? "" : head("dark", "")}
<div style="margin:auto 0">${fit("h1", `${esc(set || "[Set name]")}.<br>The <span class="box">top 5.</span>`, 172, 4)}
<p class="muted" style="font-size:42px;margin-top:44px">What the five most expensive cards really sell for.</p></div>
<p class="muted" style="font-size:30px">eBay UK sold median, 30 days to ${day(asOf)}</p>`);
}
export function videoCard(c, rank, { hidden = false } = {}) {
  const wait = hidden ? "visibility:hidden;" : "";
  return page(TALL, "dark reel", `<div style="display:flex;justify-content:space-between;align-items:flex-start">
<p class="big" style="font-size:300px;line-height:.78;margin-left:-12px">${rank}</p>${scan(c, 490)}</div>
<div style="margin-top:auto">${fit("h2", name(c), 84, 2)}<p class="muted" style="font-size:34px;margin-top:14px">${setOf(c)} · ${num(c)}</p>
${fit("p", gbp(c.medianPence), 210, 1, "font-weight:900;letter-spacing:-.05em;line-height:1;margin:18px 0 0 -8px;white-space:nowrap;" + wait)}
<p class="muted" style="font-size:30px;margin-top:10px;${wait}">Median of ${count(c.sales)} eBay UK sales, last 30 days</p></div>`);
}
export function videoOutro({ cards }, { clean = false } = {}) {
  return page(TALL, "dark reel", `${clean ? "" : head("dark", "")}
<h1 style="font-size:128px;margin-top:${clean ? 0 : 70}px">${clean ? `All five,<br><span class="box">in order.</span>` : `Got one?<br>Check <span class="box">yours.</span>`}</h1>
<div style="margin-top:64px;border-top:4px solid var(--ink)">${cards.map((c, i) => `<div style="display:flex;gap:28px;align-items:baseline;padding:24px 0;border-bottom:2px solid var(--hair);font-size:38px"><b style="width:36px;font-weight:900">${i + 1}</b><span data-fit="1" style="flex:1;min-width:0;font-weight:700;font-size:38px">${name(c)} <span class="muted" style="font-weight:500">${num(c)}</span></span><b style="font-weight:800">${gbp(c.medianPence)}</b></div>`).join("")}</div>
${clean ? `<p class="muted" style="font-size:30px;margin-top:auto">Middle price of eBay UK sales, last 30 days</p>` : `<div style="margin-top:auto;height:120px;background:var(--ink);color:var(--paper);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:46px;letter-spacing:-.02em">lastcomp.co.uk</div>`}`);
}

/* Slot 5. `linePence` is the median of the sales BEFORE the last one, so the question is a fair one. */
export function higherLower(c) {
  const side = (t, w) => `<div style="flex:1;border:4px solid var(--ink);height:120px;display:flex;align-items:center;justify-content:center;gap:16px;font-weight:800;font-size:46px;letter-spacing:-.02em">${t} ${w}</div>`;
  return page(TALL, "dark", `${head("dark", "")}
<h1 style="font-size:132px;margin-top:46px">Higher or <span class="box">lower?</span></h1>
<div style="display:flex;gap:44px;margin-top:52px">${scan(c, 440)}<div style="flex:1;min-width:0;display:flex;flex-direction:column">${fit("h2", name(c), 58, 3)}<p class="muted" style="font-size:28px;margin-top:14px">${setOf(c)}<br>${num(c)}</p>
${previous(c.strip, 30)}
<p style="font-size:34px">Did the last one sell above or below</p>${fit("p", gbp(c.linePence), 128, 1, "font-weight:900;letter-spacing:-.05em;line-height:1;margin-top:8px;white-space:nowrap")}</div></div>
<div style="display:flex;gap:28px;margin-top:auto">${side("▲", "Higher")}${side("▼", "Lower")}</div>
<p class="muted" style="font-size:28px;margin-top:28px">Answer tomorrow morning. That price is the middle of ${count(c.lineSales)} eBay UK sales.</p>`);
}
export function higherLowerAnswer(c) {
  const up = c.lastPence > c.linePence, known = c.lastPence > 0 && c.linePence > 0 && c.lastPence !== c.linePence;
  return page(TALL, "dark", `${head("dark", "Yesterday's answer")}
<h1 style="font-size:200px;margin-top:46px"><span class="box">${known ? (up ? "Higher." : "Lower.") : "[Answer]"}</span></h1>
<div style="display:flex;gap:44px;margin-top:52px">${scan(c, 330)}<div style="flex:1;min-width:0;display:flex;flex-direction:column">${fit("h2", name(c), 54, 2)}<p class="muted" style="font-size:28px;margin-top:12px">${setOf(c)} · ${num(c)}</p>
<p class="label" style="margin-top:auto;color:var(--ink)">Last comp, ${day(c.lastDate)}</p>${fit("p", gbp(c.lastPence), 150, 1, "font-weight:900;letter-spacing:-.05em;line-height:1;margin-top:8px;white-space:nowrap")}
<p style="font-size:34px;margin-top:12px"><b class="${up || !known ? "up" : "down"}">${known ? move(c.lastPence / c.linePence - 1) : "▲ +00%"}</b> <span class="muted">on ${gbp(c.linePence)}</span></p></div></div>
<div style="margin-top:auto">${strip(c.strip, 250, { price: false })}</div>
<p class="muted" style="font-size:28px;margin-top:22px">eBay UK sold, junk left out.<br>Check yours at <b style="color:var(--ink)">lastcomp.co.uk</b></p>`);
}

/* Slot 6: the frames of the guess the price Reel. The card never moves, so the eye stays on it. */
export const GUESS = ["ask", "three", "two", "one", "answer"];
export function guessFrame(c, stage) {
  const told = stage === "answer", left = { three: 3, two: 2, one: 1 }[stage], prices = [0, 1, 2].map((i) => c.options?.[i]);
  const row = (p, i) => {
    const on = told && i === c.right;
    return `<div style="display:flex;align-items:center;gap:32px;height:112px;padding:0 32px;border:4px solid var(--ink);font-weight:800;letter-spacing:-.03em;white-space:nowrap;${on ? "background:var(--ink);color:var(--paper);" : told ? "opacity:.32;" : ""}"><span style="font-size:46px;width:44px">${"ABC"[i]}</span><span style="font-size:68px">${stage === "ask" ? "£ ?" : gbp(p)}</span></div>`;
  };
  const side = told ? `<p class="label" style="color:var(--ink)">30-day median</p><p class="muted" style="font-size:32px;margin-top:10px">Middle of ${count(c.sales)} eBay UK sales</p>` : left ? `<p class="big" style="font-size:270px;line-height:.8;margin-left:-10px">${left}</p>` : "";
  return page(TALL, "dark reel", `<h1 style="font-size:108px;white-space:nowrap">${told ? `It's <span class="box">${"ABC"[c.right] || "[Answer]"}.</span>` : `Guess the <span class="box">price.</span>`}</h1>
<div style="display:flex;gap:44px;margin-top:44px">${scan(c, 440)}<div style="flex:1;min-width:0;display:flex;flex-direction:column">${fit("h2", name(c), 62, 3)}<p class="muted" style="font-size:32px;margin-top:16px">${setOf(c)}<br>${num(c)}</p><div style="margin-top:auto">${side}</div></div></div>
<div style="margin-top:auto;display:flex;flex-direction:column;gap:20px">${prices.map(row).join("")}</div>`);
}
export function guessEnd(c) {
  return page(TALL, "dark reel", `${head("dark", "")}
<div style="margin-top:64px">${fit("h2", name(c), 70, 2)}<p class="muted" style="font-size:32px;margin-top:12px">${setOf(c)} · ${num(c)}</p></div>
${fit("p", gbp(c.medianPence), 190, 1, "font-weight:900;letter-spacing:-.05em;line-height:1;margin:22px 0 0 -8px;white-space:nowrap")}
<div style="margin-top:auto">${strip(c.strip, 240, { price: false })}</div>
<p class="muted" style="font-size:30px;margin-top:20px">Each bar is a sale, ${gbp(c.loPence)} to ${gbp(c.hiPence)}. White is the latest.<br>eBay UK, last 30 days.</p>
<div style="margin-top:44px;height:120px;background:var(--ink);color:var(--paper);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:46px;letter-spacing:-.02em">Check yours: lastcomp.co.uk</div>`);
}

/* The weekly explainers: words only, no price, so they are true whenever they go out. */
export function explainer({ label, theme, title, lines, end }) {
  const h = esc(title).replace(/\[(.+?)\]/, '<br><span class="box">$1</span>');
  return page(POST, theme, `${head(theme, esc(label))}
<div style="margin-top:56px">${fit("h1", h, 116, 3)}</div>
<div style="flex:1;margin:52px 0 40px;border-top:4px solid var(--ink);display:flex;flex-direction:column">${lines.map(([t, more], i) => `<div style="flex:1;display:flex;flex-direction:column;justify-content:center;${i ? "border-top:2px solid var(--hair)" : ""}"><p style="font-weight:800;font-size:42px;letter-spacing:-.025em;line-height:1.1">${esc(t)}</p><p class="muted" style="font-size:32px;margin-top:8px">${esc(more)}</p></div>`).join("")}</div>
<p style="font-weight:700;font-size:34px;line-height:1.2;letter-spacing:-.015em;margin-bottom:36px">${esc(end)}</p>
${foot()}`);
}

/** Every picture a day needs: [file name, html, size]. A slot that is held (null) has none. */
export function daySet({ comp, top, moves, grades, budget, pair, guess, quiz, answer }) {
  return [
    ...(comp ? [["1-comp-of-the-day", compOfTheDay(comp), POST]] : []),
    ...(top ? [["2-top5-1-cover", topCover(top), POST], ...top.cards.map((c, i) => [`2-top5-${6 - i}-number-${i + 1}`, topCard(c, i + 1, top), POST]).reverse()] : []),
    ...(moves ? [["3-movers", movers(moves), POST]] : []),
    ...(grades ? [["3-grades", rawNineTen(grades), POST]] : []),
    ...(budget ? [["3-budget", whatItBuys(budget), POST]] : []),
    ...(pair ? [["3-pair", thisOrThat(pair), POST]] : []),
    ...(top ? [["4-video-1-intro", videoIntro(top), TALL], ...top.cards.flatMap((c, i) => [false, true].map((hidden) => [`4-video-${6 - i}-number-${i + 1}${hidden ? "-hidden" : ""}`, videoCard(c, i + 1, { hidden }), TALL])).reverse(), ["4-video-7-outro", videoOutro(top), TALL], ["4-video-8-intro-clean", videoIntro(top, { clean: true }), TALL], ["4-video-9-outro-clean", videoOutro(top, { clean: true }), TALL]] : []),
    ...(quiz ? [["5-higher-or-lower", higherLower(quiz), TALL]] : []),
    ...(answer ? [["5-higher-or-lower-answer", higherLowerAnswer(answer), TALL]] : []),
    ...(guess ? [...GUESS.map((s, i) => [`6-guess-${i + 1}-${s}`, guessFrame(guess, s), TALL]), ["6-guess-6-end", guessEnd(guess), TALL]] : [])
  ];
}
/** The same set with nothing filled in. */
export const PLACEHOLDER = { comp: {}, top: { cards: [{}, {}, {}, {}, {}] }, moves: { up: [{}, {}, {}], down: [{}, {}, {}] }, grades: {}, budget: { cards: [{}, {}, {}, {}] }, pair: { cards: [{}, {}] }, guess: {}, quiz: {}, answer: {} };

/** What is still a placeholder in a page, or was never a value at all. Empty means it may go out. */
export function unfilled(html) {
  const text = html.replace(/<style>.*?<\/style>/gs, " ").replace(/<[^>]*>/g, " ");
  const bad = text.match(/\[[^\]]*\]|£0+\.00|Card scan|\b(?:undefined|NaN|null)\b|[+-]00%/g) || [];
  if (/—/.test(text)) bad.push("em dash");
  if (/class="strip nosales"/.test(html)) bad.push("no counted sales");
  return [...new Set(bad)];
}
