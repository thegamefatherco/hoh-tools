/**
 * Checks the copied game files against `sources.ts`: every listed file must be present, and files
 * nobody reads are reported (not fatal), so they can be left out of the next copy.
 *
 * Usage: bun scripts/check-sources.ts [--list] [--unused]
 *   --list    print every file to copy, as paths under hoh-protos/output/<world>/<version>/
 *   --unused  print every copied file no extractor reads (otherwise only counted)
 */
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import game from "../game.json" with { type: "json" };
import { PACKAGE_ROOT } from "./lib.ts";
import { FEATURES, SOURCE_KINDS, SOURCES, sourceFile } from "./sources.ts";
import type { Feature } from "./sources.ts";

export interface SourceCheck {
  /** Listed files that are not copied yet, with the features that read them. */
  missing: { features: Feature[]; file: string }[];
  /** Copied files no feature reads. */
  unused: string[];
}

/** Where a package file comes from in hoh-protos' output. */
export const upstreamPath = (file: string): string =>
  file.startsWith("loca/") ? file.replace("loca/", "loca/by_prefix/") : file;

/** Every listed file (relative to the package root), with the features that read it. */
export const requiredFiles = (): Map<string, Feature[]> => {
  const required = new Map<string, Feature[]>();
  for (const feature of FEATURES) {
    for (const kind of SOURCE_KINDS) {
      for (const name of SOURCES[feature][kind]) {
        const file = sourceFile(kind, name);
        required.set(file, [...(required.get(file) ?? []), feature]);
      }
    }
  }
  return required;
};

export const checkSources = async (): Promise<SourceCheck> => {
  const required = requiredFiles();
  const missing = [...required]
    .filter(([file]) => !existsSync(path.join(PACKAGE_ROOT, file)))
    .map(([file, features]) => ({ features, file }));

  const copied = await Promise.all(
    SOURCE_KINDS.map(async (kind) => {
      const dir = path.join(PACKAGE_ROOT, kind);
      const entries = existsSync(dir) ? await readdir(dir) : [];
      return entries.map((entry) => `${kind}/${entry}`);
    })
  );
  const unused = copied
    .flat()
    .filter((file) => !required.has(file))
    .toSorted();
  return { missing, unused };
};

if (import.meta.main) {
  const { values: args } = parseArgs({
    options: { list: { type: "boolean" }, unused: { type: "boolean" } },
  });
  const upstream = `hoh-protos/output/${game.world}/${game.version}`;

  if (args.list === true) {
    process.stdout.write(`Copy from ${upstream}/ into packages/gamedata/:\n`);
    for (const file of [...requiredFiles().keys()].toSorted()) {
      process.stdout.write(`  ${upstreamPath(file)} -> ${file}\n`);
    }
    process.stdout.write("  proto/** -> proto/\n");
  }

  const { missing, unused } = await checkSources();
  if (unused.length > 0) {
    const byKind = SOURCE_KINDS.map(
      (kind) =>
        `${kind}: ${unused.filter((file) => file.startsWith(`${kind}/`)).length}`
    ).join(", ");
    process.stdout.write(
      `${unused.length} copied file(s) no extractor reads (${byKind}); safe to delete${args.unused === true ? ":" : ", --unused lists them."}\n`
    );
    if (args.unused === true) {
      for (const file of unused) {
        process.stdout.write(`  ${file}\n`);
      }
    }
  }
  if (missing.length > 0) {
    process.stderr.write(
      `Missing ${missing.length} file(s); copy from ${upstream}/:\n`
    );
    for (const { features, file } of missing) {
      process.stderr.write(
        `  ${upstreamPath(file)} -> ${file}  (${features.join(", ")})\n`
      );
    }
    process.exit(1);
  }
  process.stdout.write(
    `All ${requiredFiles().size} source files present (game ${game.version}).\n`
  );
}
