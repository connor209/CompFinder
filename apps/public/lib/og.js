import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The palette, for pictures. globals.css holds the same values for the pages. */
export const OG = {
  ground: "#FFB9CF", sheet: "#FFFFFF", line: "#EDEAF5", ink: "#1E1B3A", soft: "#565270",
  red: "#D92E1C", blue: "#2E62C9", sky: "#D9E6FF", butter: "#FFE3A3", up: "#0B7247", down: "#B3261E"
};

let font;
/**
 * Grandstander, read off disk; next.config.js traces the file into the deploy.
 * Null when it is missing: a picture in the wrong face beats a dead button.
 */
export async function grandstander() {
  if (font === undefined) {
    try {
      font = await readFile(join(process.cwd(), "assets", "Grandstander-800.ttf"));
    } catch (err) {
      console.error("Grandstander isn't on disk, using the default face", err);
      font = null;
    }
  }
  return font;
}
export const ogFonts = (data) => (data ? { fonts: [{ name: "Grandstander", data, style: "normal", weight: 800 }] } : {});
