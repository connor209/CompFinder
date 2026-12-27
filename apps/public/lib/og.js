import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The palette, for pictures. globals.css holds the same values for the pages. */
export const OG = {
  ground: "#FFFFFF", side: "#F4F5F6", line: "#E3E5E8", ink: "#14161A", soft: "#5C626C", up: "#0B7A43", down: "#C22B1F"
};
export const OG_FACE = "Schibsted Grotesk";

let fonts;
/**
 * ImageResponse options carrying both weights, read off disk; next.config.js
 * traces the files into the deploy. No fonts when they are missing: a picture
 * in the wrong face beats a dead button.
 */
export async function ogFonts() {
  if (fonts === undefined) {
    try {
      fonts = await Promise.all([600, 900].map(async (weight) => ({
        name: OG_FACE, weight, style: "normal", data: await readFile(join(process.cwd(), "assets", `SchibstedGrotesk-${weight}.ttf`))
      })));
    } catch (err) {
      console.error("The picture fonts aren't on disk, using the default face", err);
      fonts = null;
    }
  }
  return fonts ? { fonts } : {};
}
