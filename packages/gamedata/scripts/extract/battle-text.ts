/**
 * Extracts the names battles need: abilities of heroes and relics, and the soldiers.
 *
 * Inputs (`SOURCES["battle-text"]` in scripts/sources.ts):
 *   loca/Base.Abilities, Base.Relics, Base.Units
 *
 * Output: src/battle-text/data.json (see src/battle-text/data.ts).
 *
 * Usage: bun scripts/extract/battle-text.ts (or `bun run update` for every feature)
 */
import { sourceReader, writeData } from "../lib.ts";

const ABILITY = /^Base\.Abilities\.hero_battle_ability\.(?<id>.+)_Name$/u;
const RELIC = /^Base\.Relics\.(?<id>.+)_Name$/u;
const UNIT = /^Base\.Units\.Unit_(?<id>.+)_Name$/u;

const loca = await sourceReader("battle-text").loca();

const namesOf = (patterns: readonly RegExp[]): Record<string, string> =>
  Object.fromEntries(
    patterns.flatMap((pattern) =>
      Object.entries(loca).flatMap(([key, [name]]) => {
        const id = pattern.exec(key)?.groups?.id;
        return id === undefined || name === undefined ? [] : [[id, name]];
      })
    )
  );

const abilities = namesOf([RELIC, ABILITY]);
const units = namesOf([UNIT]);
const outFile = await writeData("battle-text", { abilities, units });

process.stdout.write(
  `battle-text: ${Object.keys(abilities).length} abilities, ${Object.keys(units).length} units -> ${outFile}\n`
);
