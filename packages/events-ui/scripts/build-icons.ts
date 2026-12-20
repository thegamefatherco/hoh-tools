/**
 * Turns the game's icon PNGs into small WebP files for the event calendar: each is trimmed to its
 * visible pixels and fitted into a transparent square.
 *
 * Input: every PNG in packages/gamedata/icons/events. Output: src/assets/<name>.webp.
 *
 * Usage: bun scripts/build-icons.ts
 */
import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

import { iconsDir } from "@hoh-tools/gamedata/icons";
import sharp from "sharp";

const ICONS_DIR = iconsDir("events");
const OUT_DIR = path.join(import.meta.dirname, "..", "src", "assets");
const SIZE = 64;
const QUALITY = 86;
const TRANSPARENT = { alpha: 0, b: 0, g: 0, r: 0 };

const entries = await readdir(ICONS_DIR);
const files = entries.filter((file) => file.endsWith(".png"));
if (files.length === 0) {
  throw new Error(`No icons in ${ICONS_DIR}`);
}

await rm(OUT_DIR, { force: true, recursive: true });
await mkdir(OUT_DIR, { recursive: true });
await Promise.all(
  files.map((file) =>
    sharp(path.join(ICONS_DIR, file))
      .ensureAlpha()
      .trim({ background: TRANSPARENT, threshold: 0 })
      .resize(SIZE, SIZE, {
        background: TRANSPARENT,
        fit: "contain",
        kernel: "lanczos3",
      })
      .webp({ effort: 6, quality: QUALITY })
      .toFile(path.join(OUT_DIR, `${path.parse(file).name}.webp`))
  )
);

process.stdout.write(`icons: ${files.length} icons -> ${OUT_DIR}\n`);
