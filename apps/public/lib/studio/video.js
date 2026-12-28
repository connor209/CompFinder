/**
 * A post as a video, made on the device it is watched on: no server encodes
 * anything. Only ever loaded by a press of "Save video", because it brings an
 * MP4 writer (mediabunny, MPL-2.0, used as published) with it.
 *
 * The words, prices, leans and dates all come from post.js, the same as the
 * picture's, so a video can't say something its picture doesn't.
 */
import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, canEncodeVideo } from "mediabunny";
import { OG } from "../palette.js";
import { INK, MARK_CARD, POUND, POUND_AT } from "../mark.js";
import { LEAN, basisLine, exact, factsOf, formatOf, linkFor, numbered, pictureName, pounds, priceText, totalOf, underLine } from "./post.js";
import { PLACE, VIDEO, endLine, sceneAt, videoPlan } from "./video-plan.js";
import { longDate } from "../market/format.js";
import { qrPath } from "../qr.js";

const { width: W, height: H, fps } = VIDEO;
const quality = () => new Quality({ bitrate: 7_000_000 });
export const NO_VIDEO = "This browser can't make videos. Use an up to date Chrome, Edge or Safari.";
export const canMakeVideo = async () => typeof VideoEncoder !== "undefined" && canEncodeVideo("avc", { width: W, height: H, quality: quality() });

// Where the scenes are laid out. PLACE then moves all of it clear of what the apps crop and cover.
const L = 70, R = W - 70, TOP = 210, FLOOR = 1545;
const clamp = (v) => Math.min(1, Math.max(0, v));
const out = (v) => 1 - (1 - clamp(v)) ** 3;
/** Past the mark and back, for something landing. */
const pop = (v) => { const x = clamp(v) - 1; return 1 + 2.2 * x ** 3 + 1.2 * x ** 2; };

/** Fetch what the video needs: { frame(t), plan, blanks }. Split from the encoding so a single frame can be looked at. */
export async function stageFor(post, canvas, { signal } = {}) {
  const plan = videoPlan(post), format = formatOf(post);
  const ctx = canvas.getContext("2d", { alpha: false });
  canvas.width = W; canvas.height = H;
  const face = getComputedStyle(document.body).fontFamily;
  const font = (size, weight = 900) => `${weight} ${size}px ${face}`;
  // A canvas never waits for a font: without this the first video is in Arial.
  // Asked for by its own name, because the stand-in next/font lists after it is
  // the device's Arial, and a phone without Arial answers that with an error.
  const needs = ["Last Comp £0123", post.title, post.subtitle, post.source, ...post.items.flatMap((x) => [x.name, x.set, x.artist])].filter(Boolean).join(" ");
  await Promise.allSettled([600, 900].map((w) => document.fonts.load(`${w} 60px ${face.split(",")[0]}`, needs)));

  const C = post.dark ? { ground: OG.ink, ink: "#FFFFFF", soft: "#B4BAC4", line: "#3A3F48", block: "#FFFFFF", onBlock: OG.ink } : { ...OG, block: OG.ink, onBlock: "#FFFFFF" };
  const art = await Promise.all(post.items.slice(0, plan.shown).map(async (x, i) => {
    if (!x.image) return null;
    const res = await fetch(`/api/studio/art?code=${post.code}&n=${i}`, { signal });
    if (res.status === 401) throw new Error("Sign in to the Studio again.");
    return res.ok ? createImageBitmap(await res.blob()) : null;
  }));

  /* -- words -- */
  const set = (size, weight, tight) => { ctx.font = font(size, weight); ctx.letterSpacing = `${tight * size}px`; };
  const wide = (words, size, weight = 900, tight = -0.03) => { set(size, weight, tight); return ctx.measureText(words).width; };
  /** The biggest size up to `size` that fits. */
  const fitted = (words, size, width, weight = 900, tight = -0.03) => Math.min(size, Math.floor((size * width) / wide(words, size, weight, tight)));
  const cut = (words, size, width, weight = 600) => { let s = words; while (s.length > 4 && wide(s, size, weight, 0) > width) s = `${s.slice(0, -2).trimEnd()}…`; return s; };
  const write = (words, x, y, size, { weight = 600, tight = weight === 900 ? -0.03 : 0, colour = C.ink, align = "left" } = {}) => {
    set(size, weight, tight); ctx.fillStyle = colour; ctx.textAlign = align; ctx.textBaseline = "alphabetic"; ctx.fillText(words, x, y);
  };
  const wrap = (words, size, width) => {
    const lines = [];
    for (const w of words.split(" ")) { const next = lines.length ? `${lines.at(-1)} ${w}` : w; if (lines.length && wide(next, size) <= width) lines[lines.length - 1] = next; else lines.push(w); }
    return lines;
  };
  /** Bold words over as few lines as `most`, as big as they'll go. */
  const heading = (words, size, width, most) => {
    let s = size, lines = wrap(words, s, width);
    while (s > 40 && (lines.length > most || lines.some((l) => wide(l, s) > width))) { s -= 4; lines = wrap(words, s, width); }
    return { size: s, lines };
  };
  /** Words in a block, centred on x, with its top at y. Returns its height. */
  const block = (words, x, y, size, grow = 1) => {
    const w = wide(words, size) + size * 0.6, h = size * 1.24;
    ctx.save(); ctx.translate(x, y + h / 2); ctx.scale(grow, grow);
    ctx.fillStyle = C.block; ctx.fillRect(-w / 2, -h / 2, w, h);
    write(words, 0, size * 0.33, size, { weight: 900, colour: C.onBlock, align: "center" });
    ctx.restore();
    return h;
  };
  const lockup = (x, y, size) => {
    write("Last", x, y, size, { weight: 900 });
    const at = x + wide("Last", size) + size * 0.14, w = wide("Comp", size) + size * 0.6;
    ctx.fillStyle = C.block; ctx.fillRect(at, y - size * 0.92, w, size * 1.3);
    write("Comp", at + size * 0.3, y, size, { weight: 900, colour: C.onBlock });
    return at + w - x;
  };

  /* -- cards, drawn once each with their corners and shadow, then moved about -- */
  const PAD = 90;
  const sprites = new Map();
  const sprite = (i, h) => {
    const key = `${i}|${h}`;
    if (sprites.has(key)) return sprites.get(key);
    const x = i == null ? { kind: "card" } : post.items[i], pic = i == null ? null : art[i], sealed = x.kind === "sealed";
    const w = Math.round(h * (sealed ? 1 : 63 / 88)), c = Object.assign(document.createElement("canvas"), { width: w + PAD * 2, height: h + PAD * 2 }), g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.beginPath(); g.roundRect(PAD, PAD, w, h, sealed ? 6 : w * 0.046);
    const plain = sealed && !post.dark;
    if (!plain) { g.shadowColor = `rgba(10,15,25,${post.dark ? 0.9 : 0.45})`; g.shadowBlur = w * 0.09; g.shadowOffsetY = w * 0.045; }
    g.fillStyle = pic ? "#FFFFFF" : post.dark ? "#2A2E36" : OG.ink; g.fill();
    g.shadowColor = "transparent"; g.clip();
    if (pic) {
      const pad = sealed ? 8 : 0, k = (sealed ? Math.min : Math.max)((w - pad * 2) / pic.width, (h - pad * 2) / pic.height);
      g.drawImage(pic, PAD + (w - pic.width * k) / 2, PAD + (h - pic.height * k) / 2, pic.width * k, pic.height * k);
    } else {
      const m = w * 0.6;
      g.translate(PAD + (w - m) / 2, PAD + (h - m) / 2); g.scale(m / 64, m / 64); g.translate(32, 32); g.rotate((-8 * Math.PI) / 180); g.translate(-32, -32);
      g.fillStyle = "#FFFFFF"; g.beginPath(); g.roundRect(...MARK_CARD); g.fill();
      g.translate(POUND_AT[0], POUND_AT[1]); g.scale(POUND_AT[2], -POUND_AT[2]); g.fillStyle = INK; g.fill(new Path2D(POUND));
    }
    // Face-down cards lie on each other, black on black, so they need an edge.
    if (i == null) { g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.roundRect(PAD, PAD, w, h, w * 0.046); g.lineWidth = 8; g.strokeStyle = C.ground; g.stroke(); }
    const made = { c, w, h };
    sprites.set(key, made);
    return made;
  };
  const lean = (i) => (post.tilt ? LEAN[(i || 0) % LEAN.length] : 0);
  /** A card centred at x, y. `in` runs 0 to 1 as it lands. */
  const card = (i, x, y, h, turn, land = 1) => {
    const s = sprite(i, h), p = out(land), k = 1 + 0.2 * (1 - p);
    ctx.save(); ctx.globalAlpha *= clamp(land * 2.6); ctx.translate(x, y - 30 * (1 - p)); ctx.rotate(((turn + (turn < 0 ? -6 : 6) * (1 - p)) * Math.PI) / 180); ctx.scale(k, k);
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(s.c, -s.w / 2 - PAD, -s.h / 2 - PAD);
    ctx.restore();
  };
  const faded = (a, fn) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha *= clamp(a); fn(); ctx.restore(); };

  /* -- what every scene shares -- */
  const head = heading(post.title, 92, R - L, 2);
  const RULE = 495;
  const small = `${basisLine(post)}.`;
  const clear = () => { ctx.globalAlpha = 1; ctx.fillStyle = C.ground; ctx.fillRect(0, 0, W, H); };
  const basisAt = (y) => write(small, W / 2, y, fitted(small, 34, R - L, 600, 0), { colour: C.soft, align: "center" });
  const top = (left = 1) => {
    lockup(L, TOP + 44, 48);
    write(longDate(post.asOf), R, TOP + 43, 30, { align: "right" });
    const step = head.size * 1.02, y = (RULE + TOP + 78) / 2 - (step * head.lines.length) / 2 + head.size * 0.8;
    head.lines.forEach((l, i) => write(l, L, y + i * step, head.size, { weight: 900 }));
    ctx.fillStyle = C.line; ctx.fillRect(L, RULE, R - L, 7);
    ctx.fillStyle = C.ink; ctx.fillRect(L, RULE, (R - L) * left, 7);
  };
  const nameAt = (x, at, y, width, size = 50) => {
    const n = pictureName(x, post), s = Math.max(size * 0.68, fitted(n, size, width, 900));
    write(cut(n, s, width, 900), at, y, s, { weight: 900, align: "center" });
    const u = underLine(x, post);
    if (u) write(cut(u, size * 0.7, width), at, y + size * 0.98, size * 0.7, { colour: C.soft, align: "center" });
  };
  const priceSize = (words, size, width) => fitted(words, size, width - size * 0.6);

  /* -- the scenes -- */
  const intro = () => {
    lockup(L, TOP + 58, 64);
    write(longDate(post.asOf), R, TOP + 57, 32, { align: "right" });
    ctx.fillStyle = C.ink; ctx.fillRect(L, TOP + 100, R - L, 7);
    const h = heading(post.title, 156, R - L, 3), y = TOP + 130 + h.size;
    h.lines.forEach((l, i) => write(l, L, y + i * h.size, h.size, { weight: 900 }));
    const under = y + (h.lines.length - 1) * h.size + 84;
    if (post.subtitle) write(cut(post.subtitle, 40, R - L), L, under, 40, { colour: C.soft });
    // Face down, so nothing is given away.
    const from = post.subtitle ? under + 30 : under - 40, n = Math.min(3, plan.shown), tall = Math.min(620, FLOOR - 100 - from);
    const mid = from + 40 + (FLOOR - 60 - from) / 2 - 10;
    for (const [dx, turn] of n === 1 ? [[0, -4]] : n === 2 ? [[-150, -7], [150, 6]] : [[-215, -10], [215, 9], [0, -2]]) card(null, W / 2 + dx, mid, Math.round(tall * (n === 1 ? 1 : 0.86)), turn);
    basisAt(FLOOR);
  };

  const spent = (i) => post.items.slice(i, plan.shown).reduce((n, x) => n + (x.pence || 0), 0);
  const item = (s, t) => {
    const x = post.items[s.i], budget = format === "budget", guess = s.kind === "guess", shown = !guess || t >= s.reveal;
    top(guess && !shown ? 1 - t / s.reveal : guess ? 0 : 1);
    const above = budget ? 600 : 520, sealed = x.kind === "sealed";
    // A sealed photo is square, so it is kept small enough to leave the number its room.
    const most = 1310 - above - 20, tall = sealed ? Math.min(600, most) : most, mid = above + 20 + most / 2;
    if (budget) {
      const got = exact(spent(s.i)), y = 585;
      write(got, L, y, 70, { weight: 900 });
      if (post.budget) write(`of ${pounds(post.budget)}`, L + wide(got, 70) + 18, y, 40, { colour: C.soft });
      const n = `${plan.shown - s.i} of ${plan.shown}`;
      write(n, R, y, 40, { colour: C.soft, align: "right" });
    }
    // Drawn before the cards, so a card can lie over the edge of it.
    if (numbered(post)) { const no = String(s.i + 1), size = fitted(no, 190, sealed ? 155 : 190); write(no, L - 6, above + 20 + size * 0.82, size, { weight: 900 }); }
    const pile = !sealed;
    // Cards land on the ones before. A sealed product is a photo on white, so the last one goes first.
    if (pile) for (let k = Math.min(plan.shown - 1, s.i + 3); k > s.i; k--) { if (post.items[k].kind !== "sealed") card(k, W / 2, mid, tall, lean(k) * 1.5); }
    card(s.i, W / 2, mid, tall, lean(s.i) * (pile ? 1.5 : 0.6), t / 0.28);
    const words = shown ? priceText(x.pence, post) : "£?", size = priceSize(words, 118, 720);
    const since = guess && shown ? t - s.reveal : t - 0.1;
    faded(since / 0.08, () => block(words, W / 2, mid + tall / 2 - size * 0.62, size, 0.72 + 0.28 * pop(since / 0.22)));
    faded((t - 0.06) / 0.12, () => nameAt(x, W / 2, mid + tall / 2 + 136, R - L));
    basisAt(FLOOR);
  };

  const spotlight = (s, t) => {
    const x = post.items[0], tall = 700, mid = 545 + tall / 2, named = post.title.toLowerCase().includes(x.name.toLowerCase());
    top();
    card(0, W / 2, mid, tall, lean(0) * 1.2, t / 0.34);
    const words = priceText(x.pence, post), size = priceSize(words, 124, 760);
    faded((t - 0.9) / 0.1, () => block(words, W / 2, 545 + tall - size * 0.62, size, 0.72 + 0.28 * pop((t - 0.9) / 0.26)));
    if (!named) faded((t - 0.2) / 0.2, () => write(cut(x.name, 40, R - L, 900), W / 2, 1372, 40, { weight: 900, align: "center" }));
    const w = (R - L - 44) / 2, y = named ? 1355 : 1400;
    factsOf(x, post).slice(0, named ? 4 : 2).forEach(([k, v], n) => faded((t - 1.5 - n * 0.35) / 0.2, () => {
      const left = L + (n % 2) * (w + 44), at = y + Math.floor(n / 2) * 82;
      write(k, left, at, 25, { colour: C.soft });
      write(cut(v, 36, w, 900), left, at + 37, 36, { weight: 900 });
    }));
    basisAt(FLOOR);
  };

  const versus = (s, t) => {
    top();
    const tall = 590, mid = 610 + tall / 2, w = 440;
    [[0, 285], [1, 795]].forEach(([i, at]) => {
      const x = post.items[i], own = t - i * 0.9;
      if (!x || own < 0) return;
      card(i, at, mid, tall, lean(i) * 1.2, own / 0.3);
      const words = priceText(x.pence, post), size = priceSize(words, 84, w);
      faded((own - 0.12) / 0.08, () => block(words, at, 610 + tall - size * 0.62, size, 0.72 + 0.28 * pop((own - 0.12) / 0.24)));
      faded((own - 0.08) / 0.14, () => nameAt(x, at, 1332, w + 30, 42));
    });
    faded((t - 0.6) / 0.15, () => write("or", W / 2, mid + 22, 66, { weight: 900, align: "center" }));
    basisAt(FLOOR);
  };

  const qr = post.qr ? qrPath(`https://${linkFor(post)}`) : null, dots = qr && new Path2D(qr.d);
  const end = (s, t) => {
    const n = Math.min(3, plan.shown), sealed = post.items.slice(0, n).some((x) => x.kind === "sealed");
    // Sealed photos are square on white, so they stand side by side: overlapped, one would blank out the next.
    const tall = sealed && n > 1 ? 300 : 430, mid = TOP + 130 + 215 + (qr ? 0 : 160), down = qr ? 0 : 260;
    const size = 64, w = wide("Last", size) + size * 0.14 + wide("Comp", size) + size * 0.6;
    lockup((W - w) / 2, TOP + 58, size);
    const apart = sealed ? [320, 175] : [215, 165];
    const seats = n === 1 ? [[0, 0]] : n === 2 ? [[1, apart[1]], [0, -apart[1]]] : [[2, apart[0]], [1, -apart[0]], [0, 0]];
    for (const [i, dx] of seats) card(i, W / 2 + dx, mid, tall, n === 1 ? -3 : dx / (sealed ? 80 : 28), t / 0.3 + 0.4);
    const words = endLine(post), link = linkFor(post);
    write(words, W / 2, 888 + down, fitted(words, 48, R - L), { weight: 900, align: "center" });
    const ls = fitted(link, 92, R - L - 50);
    block(link, W / 2, 920 + down, ls);
    if (qr) {
      const side = 410, y = 1075, k = side / qr.size;
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect((W - side) / 2, y, side, side);
      ctx.save(); ctx.translate((W - side) / 2, y); ctx.scale(k, k); ctx.fillStyle = OG.ink; ctx.fill(dots); ctx.restore();
    }
    const dated = `${basisLine(post)}, ${longDate(post.asOf)}.`;
    write(dated, W / 2, FLOOR, fitted(dated, 34, R - L, 600, 0), { colour: C.soft, align: "center" });
  };

  const scenes = { intro, item, guess: item, spotlight, versus, end };
  return {
    plan, blanks: art.filter((a) => !a).length,
    frame(t) { const s = sceneAt(plan, t); clear(); ctx.save(); ctx.transform(PLACE.scale, 0, 0, PLACE.scale, PLACE.x, PLACE.y); scenes[s.kind](s, t - s.at); ctx.restore(); },
    close() { for (const a of art) a?.close?.(); }
  };
}

/** The whole thing: { blob, secs, blanks }. Throws in words fit to show. */
export async function makeVideo(post, { onProgress, signal } = {}) {
  if (!(await canMakeVideo())) throw new Error(NO_VIDEO);
  const canvas = document.createElement("canvas");
  const stage = await stageFor(post, canvas, { signal });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec: "avc", quality: quality(), keyFrameInterval: 1, latencyMode: "quality" });
  output.addVideoTrack(source, { frameRate: fps });
  try {
    await output.start();
    const frames = Math.round(stage.plan.secs * fps);
    for (let f = 0; f < frames; f++) {
      signal?.throwIfAborted();
      stage.frame(f / fps);
      await source.add(f / fps, 1 / fps);
      // Let the page breathe, or the count never moves and Stop can't be pressed.
      if (f % 6 === 0) { onProgress?.(f / frames); await new Promise((r) => setTimeout(r)); }
    }
    await output.finalize();
    return { blob: new Blob([output.target.buffer], { type: "video/mp4" }), secs: frames / fps, blanks: stage.blanks };
  } catch (err) {
    if (output.state !== "finalized" && output.state !== "canceled") await output.cancel().catch(() => {});
    throw err;
  } finally { stage.close(); }
}
