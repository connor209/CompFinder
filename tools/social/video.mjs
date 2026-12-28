/**
 * The day's two videos, each made from frames render.mjs drew. The countdown: the
 * cover, then each card from 5 to 1 with its price held back a moment, then the full list.
 * Guess the price: the card and the question at once, three prices, 3, 2, 1, the
 * answer, then the sales behind it.
 * It draws no words of its own, so nothing can be in the video that wasn't
 * checked as a picture. The sound is silence: some apps refuse a file with none.
 */
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";

export const FPS = 30, MIN_SECONDS = 20, MAX_SECONDS = 30;
const SLIDE = 0.35, REVEAL = 0.25;

/** [frame, seconds on screen, how it arrives, how long that takes]. Number 1 is kept back longest. */
export const PLAN = [
  ["4-video-1-intro", 2.6],
  ...[5, 4, 3, 2, 1].flatMap((n) => [
    [`4-video-${7 - n}-number-${n}-hidden`, n === 1 ? 2.2 : 1.5, "slideup", SLIDE],
    [`4-video-${7 - n}-number-${n}`, n === 1 ? 3.6 : 2.9, "wiperight", REVEAL]
  ]),
  ["4-video-7-outro", 4, "slideup", SLIDE]
];
/** The card is in the first frame, which is also the Reel's cover, so that one is kept. */
export const GUESS_PLAN = [
  ["6-guess-1-ask", 1.8],
  ["6-guess-2-three", 2.2, "fade", 0.2],
  ["6-guess-3-two", 1.2, "fade", 0.1],
  ["6-guess-4-one", 1.2, "fade", 0.1],
  ["6-guess-5-answer", 3.8, "wiperight", REVEAL],
  ["6-guess-6-end", 3.8, "slideup", SLIDE]
];
export const TOP_VIDEO = { plan: PLAN, name: "4-top5-video.mp4", min: MIN_SECONDS, max: MAX_SECONDS };
/** The countdown again for TikTok, on frames with no logo or address. Made first, and named to sort second. */
export const CLEAN_VIDEO = { ...TOP_VIDEO, name: "4-top5b-tiktok.mp4", keep: PLAN.map(([f]) => f), plan: PLAN.map(([f, ...how]) => [{ "4-video-1-intro": "4-video-8-intro-clean", "4-video-7-outro": "4-video-9-outro-clean" }[f] || f, ...how]) };
export const GUESS_VIDEO = { plan: GUESS_PLAN, name: "6-guess-the-price.mp4", min: 10, max: 16, keep: ["6-guess-1-ask"] };
export const seconds = (plan = PLAN) => plan.reduce((t, [, s, , over = 0]) => t + s - over, 0);

function args(dir, out, PLAN) {
  const T = seconds(PLAN).toFixed(3), inputs = PLAN.flatMap(([f, s]) => ["-loop", "1", "-framerate", String(FPS), "-t", String(s), "-i", join(dir, `${f}.png`)]);
  const steps = PLAN.map((_, i) => `[${i}:v]format=yuv420p,setsar=1,settb=1/${FPS}[f${i}]`);
  let last = "f0", at = PLAN[0][1];
  PLAN.slice(1).forEach(([, s, how, over], i) => {
    steps.push(`[${last}][f${i + 1}]xfade=transition=${how}:duration=${over}:offset=${(at - over).toFixed(3)}[x${i + 1}]`);
    at += s - over; last = `x${i + 1}`;
  });
  return ["-v", "error", "-y", ...inputs, "-f", "lavfi", "-t", T, "-i", "anullsrc=r=48000:cl=stereo", "-filter_complex", steps.join(";"), "-map", `[${last}]`, "-map", `${PLAN.length}:a`,
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS), "-g", String(FPS * 2), "-flags", "+cgop", "-c:a", "aac", "-b:a", "128k", "-t", T, "-movflags", "+faststart", out];
}

/** What is wrong with a finished file, from ffprobe's answer. Empty means it can go out. */
export function faults(probe, { plan, min, max } = TOP_VIDEO) {
  const v = probe?.streams?.find((s) => s.codec_type === "video"), a = probe?.streams?.find((s) => s.codec_type === "audio"), long = Number(probe?.format?.duration), bad = [];
  if (!v) return ["there is no picture in it"];
  if (v.codec_name !== "h264" || v.pix_fmt !== "yuv420p") bad.push(`it is ${v.codec_name} ${v.pix_fmt}, not h264 yuv420p`);
  if (v.width !== 1080 || v.height !== 1920) bad.push(`it is ${v.width}x${v.height}`);
  if (!a) bad.push("it has no sound track");
  if (!(long >= min && long <= max)) bad.push(`it runs ${long || 0} seconds`);
  if (Math.abs(long - seconds(plan)) > 0.2) bad.push("a frame is missing or too long");
  return bad;
}

/** Makes `<dir>/<name>` and clears its frames away. { file } or { why }. */
export function makeVideo(dir, video = TOP_VIDEO) {
  const { plan, name, keep = [] } = video, missing = plan.map(([f]) => f).filter((f) => !existsSync(join(dir, `${f}.png`)));
  if (missing.length) return { why: `no frame for ${missing.join(", ")}` };
  const file = join(dir, name), run = spawnSync("ffmpeg", args(dir, file, plan), { encoding: "utf8", timeout: 300000 });
  const fail = (why) => { rmSync(file, { force: true }); return { why }; };
  if (run.error || run.status !== 0) return fail(`ffmpeg failed: ${run.error?.message || String(run.stderr).trim().slice(-300)}`);
  const probe = spawnSync("ffprobe", ["-v", "error", "-of", "json", "-show_streams", "-show_format", file], { encoding: "utf8", timeout: 30000 });
  let bad; try { bad = faults(JSON.parse(probe.stdout), video); } catch { bad = ["it couldn't be read back"]; }
  if (bad.length) return fail(bad.join("; "));
  plan.filter(([f]) => !keep.includes(f)).forEach(([f]) => rmSync(join(dir, `${f}.png`)));
  return { file };
}
