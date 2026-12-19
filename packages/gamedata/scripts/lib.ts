/** File access shared by the extractors: reads only what `sources.ts` lists, writes `src/<feature>/data.json`. */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import game from "../game.json" with { type: "json" };
import { SOURCES, sourceFile } from "./sources.ts";
import type { Feature, SourceKind } from "./sources.ts";

export const PACKAGE_ROOT = path.join(import.meta.dirname, "..");

/** The game version the copied files come from (`game.json`). */
export const GAME_VERSION: string = game.version;

/** Loca entries by key; the first string is the text. */
export type Loca = Record<string, string[]>;

const readJson = async <T>(file: string): Promise<T> =>
  JSON.parse(await readFile(file, "utf-8")) as T;

const readListed = <T>(
  feature: Feature,
  kind: SourceKind,
  name: string
): Promise<T> => {
  const listed: readonly string[] = SOURCES[feature][kind];
  if (!listed.includes(name)) {
    throw new Error(
      `${feature} reads ${kind} ${name}, which scripts/sources.ts does not list`
    );
  }
  return readJson<T>(path.join(PACKAGE_ROOT, sourceFile(kind, name)));
};

export interface SourceReader {
  gamedesign: <T>(name: string) => Promise<T>;
  /** Every loca file the feature lists, merged. */
  loca: () => Promise<Loca>;
  startup: <T>(name: string) => Promise<T>;
}

export const sourceReader = (feature: Feature): SourceReader => ({
  gamedesign: <T>(name: string) => readListed<T>(feature, "gamedesign", name),
  loca: async () =>
    Object.assign(
      {},
      ...(await Promise.all(
        SOURCES[feature].loca.map((name) =>
          readListed<Loca>(feature, "loca", name)
        )
      ))
    ) as Loca,
  startup: <T>(name: string) => readListed<T>(feature, "startup", name),
});

/** Writes a feature's compact data; returns its path relative to the package. */
export const writeData = async (
  feature: Feature,
  data: unknown
): Promise<string> => {
  const file = path.join(PACKAGE_ROOT, "src", feature, "data.json");
  await writeFile(file, `${JSON.stringify(data)}\n`);
  return path.relative(PACKAGE_ROOT, file);
};
