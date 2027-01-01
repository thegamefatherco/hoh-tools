/**
 * Turns the game's icon PNGs into small WebP files for the equipment UI.
 *
 * Inputs (packages/gamedata/icons/equipment; the folders hold more icons than are used now):
 *   unit_stats/icon_unit_stat_<Stat>[_percent].png      stats of attributes and set bonuses
 *   equipment_sets/icon_equipmentset_<set>.png          one per set
 *   equipment_sets/icon_equipment_<set>_<slot>.png      one per item, fallback_equipment_<slot>
 *   classes/icon_class_<class>.png                      hero classes
 *   all_icons/icon_element_<colour>.png                 hero element colours
 *   equipment/icon_flat_equipment_slot_<slot>.png       slots
 *   all_icons/icon_embers.png                           embers
 *   all_icons/icon_relic_dust.png, icon_orichalcum_*    what relics and the Pantheon cost
 *   relics/full_relic_<relic>.png                       relics
 *   pantheon/icon_pantheon_<node>.png                   Pantheon nodes with their own artwork
 *
 * Each icon is trimmed to its visible pixels, fitted into a transparent square and saved as
 * `<out>/<kind>/<name>.webp`. Missing set, item, class, colour or slot icons fail the build;
 * stats without an icon are listed and skipped (the UI shows none), and items without one get
 * the slot's fallback.
 *
 * Usage: bun scripts/build-icons.ts [--out <dir>]
 *   default out: ../equipment-ui/src/assets
 */
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";

import { iconsDir } from "@hoh-tools/gamedata/icons";
import { PANTHEON_DATA } from "@hoh-tools/gamedata/pantheon";
import sharp from "sharp";

import {
  ATTRIBUTES,
  CLASS_IDS,
  HERO_COLORS,
  SETS,
  SLOT_IDS,
  GROUPS,
} from "../src/data.ts";
import type { Calc } from "../src/data.ts";
import {
  itemIconName,
  statIconCandidates,
  statIconName,
} from "../src/icons.ts";
import { RELICS } from "../src/relics.ts";

const PACKAGE_ROOT = path.join(import.meta.dirname, "..");
const ICONS_DIR = iconsDir("equipment");
const DEFAULT_OUT = path.join(
  PACKAGE_ROOT,
  "..",
  "equipment-ui",
  "src",
  "assets"
);
const SMALL = 48;
const LARGE = 96;
const QUALITY = 86;
const TRANSPARENT = { alpha: 0, b: 0, g: 0, r: 0 };

interface Job {
  kind: string;
  name: string;
  size: number;
  source: string;
}

const icon = (folder: string, file: string): string =>
  path.join(ICONS_DIR, folder, `${file}.png`);

const convert = async (job: Job, outDir: string): Promise<void> => {
  await sharp(job.source)
    .ensureAlpha()
    .trim({ background: TRANSPARENT, threshold: 0 })
    .resize(job.size, job.size, {
      background: TRANSPARENT,
      fit: "contain",
      kernel: "lanczos3",
    })
    .webp({ effort: 6, quality: QUALITY })
    .toFile(path.join(outDir, job.kind, `${job.name}.webp`));
};

const outFlag = process.argv.indexOf("--out");
const outDir =
  outFlag > 0 ? path.resolve(process.argv[outFlag + 1] ?? "") : DEFAULT_OUT;

const pantheonNodes = Object.values(PANTHEON_DATA.trees)
  .flat()
  .flatMap((layer) => layer.nodes);
const pantheonIcons = new Set(
  pantheonNodes.flatMap(({ icon: name }) => name ?? [])
);

const required: Job[] = [
  ...SETS.map((set) => ({
    kind: "sets",
    name: set.id,
    size: SMALL,
    source: icon("equipment_sets", `icon_equipmentset_${set.id.toLowerCase()}`),
  })),
  ...CLASS_IDS.map((classId) => ({
    kind: "classes",
    name: classId,
    size: SMALL,
    source: icon("classes", `icon_class_${classId.toLowerCase()}`),
  })),
  ...HERO_COLORS.map((color) => ({
    kind: "elements",
    name: color,
    size: SMALL,
    source: icon("all_icons", `icon_element_${color}`),
  })),
  ...SLOT_IDS.map((slot) => ({
    kind: "slots",
    name: slot,
    size: SMALL,
    source: icon("equipment", `icon_flat_equipment_slot_${slot.toLowerCase()}`),
  })),
  {
    kind: "misc",
    name: "embers",
    size: SMALL,
    source: icon("all_icons", "icon_embers"),
  },
  ...["relic_dust", ...Object.keys(PANTHEON_DATA.resources)].map(
    (resource) => ({
      kind: "misc",
      name: resource,
      size: SMALL,
      source: icon("all_icons", `icon_${resource}`),
    })
  ),
  ...RELICS.map((relic) => ({
    kind: "relics",
    name: relic.id,
    size: LARGE,
    source: icon("relics", `full_relic_${relic.id}`),
  })),
  ...[...pantheonIcons].map((name) => ({
    kind: "pantheon",
    name,
    size: LARGE,
    source: name.startsWith("stat_")
      ? icon("unit_stats", `icon_unit_${name}`)
      : icon("pantheon", `icon_pantheon_${name}`),
  })),
];

const missing: string[] = [];
for (const job of required) {
  if (!existsSync(job.source)) {
    missing.push(path.relative(ICONS_DIR, job.source));
  }
}

// Items: the set's own picture for each slot of its group, else the slot's fallback.
const items: Job[] = [];
const itemFallbacks: string[] = [];
for (const set of SETS) {
  for (const slot of GROUPS.get(set.group) ?? []) {
    const own = icon(
      "equipment_sets",
      `icon_equipment_${set.id.toLowerCase()}_${slot.toLowerCase()}`
    );
    const fallback = icon(
      "equipment_sets",
      `fallback_equipment_${slot.toLowerCase()}`
    );
    const ownExists = existsSync(own);
    if (!ownExists) {
      itemFallbacks.push(itemIconName(set.id, slot));
      if (!existsSync(fallback)) {
        missing.push(path.relative(ICONS_DIR, fallback));
      }
    }
    items.push({
      kind: "items",
      name: itemIconName(set.id, slot),
      size: LARGE,
      source: ownExists ? own : fallback,
    });
  }
}

if (missing.length > 0) {
  throw new Error(
    `Missing ${missing.length} icon(s) in ${ICONS_DIR}: ${missing.join(", ")}`
  );
}

// Stats: every stat an attribute, a set bonus or a Pantheon node boosts, by how it applies.
const statKeys = new Map<string, { calc: Calc; stat: string }>();
for (const { calc, stat } of [
  ...ATTRIBUTES,
  ...SETS.flatMap((set) => set.bonuses),
  ...pantheonNodes.flatMap((node) => node.boosts),
]) {
  statKeys.set(statIconName(stat, calc), { calc, stat });
}
const stats: Job[] = [];
const statsWithoutIcon: string[] = [];
for (const [name, { calc, stat }] of [...statKeys].toSorted(([left], [right]) =>
  left.localeCompare(right)
)) {
  let source: string | undefined;
  for (const candidate of statIconCandidates(stat, calc)) {
    const file = icon("unit_stats", candidate);
    if (existsSync(file)) {
      source = file;
      break;
    }
  }
  if (source === undefined) {
    statsWithoutIcon.push(name);
  } else {
    stats.push({ kind: "stats", name, size: SMALL, source });
  }
}

const jobs = [...required, ...items, ...stats];
await rm(outDir, { force: true, recursive: true });
await Promise.all(
  [...new Set(jobs.map((job) => job.kind))].map((kind) =>
    mkdir(path.join(outDir, kind), { recursive: true })
  )
);
await Promise.all(jobs.map((job) => convert(job, outDir)));

process.stdout.write(
  `icons: ${jobs.length} icons -> ${outDir}\n` +
    `  items on the slot fallback: ${itemFallbacks.join(", ") || "none"}\n` +
    `  stats without an icon: ${statsWithoutIcon.join(", ") || "none"}\n`
);
