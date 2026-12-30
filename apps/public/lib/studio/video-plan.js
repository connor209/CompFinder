/**
 * What happens when in a post's video. Pure, so the timing can be tested
 * without a browser: video.js only draws what this says.
 *
 * 8 to 15 seconds: long enough to read, short enough to be watched twice.
 */
import { formatOf } from "./post.js";

export const VIDEO = { width: 1080, height: 1920, fps: 30, least: 8, most: 15 };
/**
 * What a phone leaves alone. In the feed a Reel is cropped to 4:5, which takes
 * 285 off the top; the caption lies along the bottom and the buttons run down
 * the right. Even side to side, because the cards are centred.
 */
export const CLEAR = { left: 140, right: 940, top: 295, bottom: 1500 };
/** The scenes are laid out on 70 to 1010 across, from 205 down, then drawn at this size inside CLEAR. */
const DRAWN = { left: 70, right: 1010, top: 205 };
const scale = (CLEAR.right - CLEAR.left) / (DRAWN.right - DRAWN.left);
export const PLACE = { scale, x: CLEAR.left - DRAWN.left * scale, y: CLEAR.top - DRAWN.top * scale };
/** A guess needs time to be made, so fewer fit. */
export const VIDEO_MAX = { grid: 15, budget: 15, guess: 5, swing: 8, spotlight: 1, versus: 2, worth: 15 };
const INTRO = 1, END = 2.9;

/** { scenes: [{ kind, at, secs, i, reveal }], secs, shown, cut }. Items run last to first. */
export function videoPlan(post) {
  const format = formatOf(post), shown = Math.min(post.items.length, VIDEO_MAX[format]);
  const scenes = [];
  const put = (kind, secs, more = {}) => { const last = scenes.at(-1); scenes.push({ kind, at: last ? last.at + last.secs : 0, secs, ...more }); };
  const room = VIDEO.most - INTRO - END, need = VIDEO.least - INTRO - END;
  put("intro", INTRO);
  if (format === "spotlight") put("spotlight", 5.2, { i: 0 });
  else if (format === "versus") put("versus", 5.6);
  else if (format === "guess") {
    const each = Math.max(need, Math.min(room, shown * 2.6)) / shown;
    // Two thirds of it to have a guess, a third to take in the answer.
    for (let i = shown - 1; i >= 0; i--) put("guess", each, { i, reveal: each * 0.66 });
  } else {
    // The top one is what people waited for, so it stays up longest.
    const beat = shown > 1 ? Math.min(1.5, (room - 1.9) / (shown - 1)) : 0;
    for (let i = shown - 1; i > 0; i--) put("item", beat, { i });
    put("item", Math.max(1.9, need - beat * (shown - 1)), { i: 0 });
  }
  put("end", END);
  const last = scenes.at(-1);
  return { scenes, secs: last.at + last.secs, shown, cut: post.items.length - shown };
}
export const sceneAt = (plan, t) => plan.scenes.findLast?.((s) => s.at <= t + 1e-6) || [...plan.scenes].reverse().find((s) => s.at <= t + 1e-6) || plan.scenes[0];

/** What the address on the last screen leads to. */
export function endLine(post) {
  const daily = post.basis === "guide" ? ", with today’s prices" : "";
  return { grid: `See the full list${daily}`, budget: `See the full list${daily}`, swing: `See them all${daily}`, versus: `See them both${daily}`, guess: `See every answer${daily}`, spotlight: "Look up any card", worth: "See every card" }[formatOf(post)];
}
export default { VIDEO, CLEAR, PLACE, VIDEO_MAX, videoPlan, sceneAt, endLine };
