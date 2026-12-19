/**
 * Turns the source icon PNGs into small WebP files for the layout map.
 *
 * Map icons: `{food,embers}.png` and `icon_<product>.png` of packages/gamedata/icons/city-layout for the
 * good each workshop level adds (derived from the game data). Each is trimmed to its
 * visible pixels, fitted into a transparent 96x96 square and saved as
 * `<out>/icons/<name>.webp`. Products without a source icon are listed, not fatal: the
 * map shows the workshop's name instead.
 *
 * Happiness icons: `happiness_<tier>.png` for tiers 0..3, saved as
 * `<out>/happiness/<tier>.webp`.
 *
 * Usage: bun scripts/build-icons.ts [--out <dir>]
 *   default out: ../city-layout-ui/src/assets
 */
import { access, mkdir } from "node:fs/promises";
import path from "node:path";

import { iconsDir } from "@hoh-tools/gamedata/icons";
import sharp from "sharp";

import { BUILDINGS, workshopProduct } from "../src/data.ts";

const PACKAGE_ROOT = path.join(import.meta.dirname, "..");
const ICONS_DIR = iconsDir("city-layout");
const DEFAULT_OUT = path.join(
  PACKAGE_ROOT,
  "..",
  "city-layout-ui",
  "src",
  "assets"
);
const PLAIN_ICONS = ["food", "embers"];
const HAPPINESS_TIERS = [0, 1, 2, 3];
const ICON_SIZE = 96;
const QUALITY = 86;
const TRANSPARENT = { alpha: 0, b: 0, g: 0, r: 0 };

const exists = async (file: string): Promise<boolean> => {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
};

const convert = async (source: string, target: string): Promise<void> => {
  await sharp(source)
    .ensureAlpha()
    .trim({ background: TRANSPARENT, threshold: 0 })
    .resize(ICON_SIZE, ICON_SIZE, {
      background: TRANSPARENT,
      fit: "contain",
      kernel: "lanczos3",
    })
    .webp({ effort: 6, quality: QUALITY })
    .toFile(target);
};

const outFlag = process.argv.indexOf("--out");
const outDir =
  outFlag > 0 ? path.resolve(process.argv[outFlag + 1] ?? "") : DEFAULT_OUT;

const products = [
  ...new Set(
    BUILDINGS.map(workshopProduct).filter(
      (product): product is string => product !== null
    )
  ),
].toSorted();
const productSources = await Promise.all(
  products.map(async (name) => {
    const source = path.join(ICONS_DIR, `icon_${name}.png`);
    return { found: await exists(source), name, source };
  })
);
const withoutIcon = productSources
  .filter((icon) => !icon.found)
  .map((icon) => icon.name);
const icons = [
  ...PLAIN_ICONS.map((name) => ({
    name,
    source: path.join(ICONS_DIR, `${name}.png`),
  })),
  ...productSources.filter((icon) => icon.found),
];

await mkdir(path.join(outDir, "icons"), { recursive: true });
await mkdir(path.join(outDir, "happiness"), { recursive: true });
await Promise.all([
  ...icons.map(({ name, source }) =>
    convert(source, path.join(outDir, "icons", `${name}.webp`))
  ),
  ...HAPPINESS_TIERS.map((tier) =>
    convert(
      path.join(ICONS_DIR, `happiness_${tier}.png`),
      path.join(outDir, "happiness", `${tier}.webp`)
    )
  ),
]);

process.stdout.write(
  `icons: ${icons.length} map icons and ${HAPPINESS_TIERS.length} happiness icons -> ${outDir}\n`
);
if (withoutIcon.length > 0) {
  process.stdout.write(
    `no icon (map shows the name): ${withoutIcon.join(", ")}\n`
  );
}
