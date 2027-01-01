/**
 * Extracts every relic: who can wear it, what it does at each step and what the steps cost.
 *
 * Inputs (gamedesign/, loca/; the exact list is `SOURCES.relics` in scripts/sources.ts):
 *   RelicDefinitionDTO.json          rarity, class, levels
 *   RelicCostDefinitionDTO.json      dust and copies per level
 *   BattleAbilityDefinitionDTO.json  numbers of the ability texts
 *   loca/Base.*.json                 names and ability texts
 *
 * Output: src/relics/data.json (see src/relics/types.ts).
 *
 * Usage: bun scripts/extract/relics.ts (or `bun run update` for every feature)
 */
import type { RelicData, RelicDef, RelicStep } from "../../src/relics/types.ts";
import { abilitiesText } from "../ability-text.ts";
import type { RawAbility } from "../ability-text.ts";
import { GAME_VERSION, sourceReader, writeData } from "../lib.ts";

interface RawRelicLevel {
  abilities?: string[];
  ascension_level?: number;
  level: number;
  relic_cost_definition_id: string;
}
interface RawRelic {
  definition_id: string;
  hero_equip_filter?: { hero_class_definition_id?: string };
  level_data: RawRelicLevel[];
  relic_rarity_definition_id: string;
}
interface RawRelicCost {
  consumed_relics?: { amount?: string; relic_definition_id: string }[];
  definition_id: string;
  upgrade_cost?: { costs?: { amount?: string; definition_id: string }[] };
}

const DUST = "resource.relic_dust";

const source = sourceReader("relics");

const strip = (id: string): string => id.slice(id.indexOf(".") + 1);

const [rawRelics, rawCosts, rawAbilities, loca] = await Promise.all([
  source.gamedesign<RawRelic[]>("RelicDefinitionDTO.json"),
  source.gamedesign<RawRelicCost[]>("RelicCostDefinitionDTO.json"),
  source.gamedesign<RawAbility[]>("BattleAbilityDefinitionDTO.json"),
  source.loca(),
]);

const costs = new Map(rawCosts.map((cost) => [cost.definition_id, cost]));
const abilities = new Map(rawAbilities.map((ability) => [ability.id, ability]));

const dustOf = (cost: RawRelicCost): number => {
  let dust = 0;
  for (const { amount, definition_id: id } of cost.upgrade_cost?.costs ?? []) {
    if (id !== DUST) {
      throw new Error(`${cost.definition_id} costs ${id}, not only dust`);
    }
    dust += Number(amount ?? "0");
  }
  return dust;
};

const copiesOf = (cost: RawRelicCost, relicId: string): number => {
  let copies = 0;
  for (const consumed of cost.consumed_relics ?? []) {
    if (consumed.relic_definition_id !== relicId) {
      throw new Error(`${cost.definition_id} consumes another relic`);
    }
    copies += Number(consumed.amount ?? "0");
  }
  return copies;
};

const relicDef = (raw: RawRelic): RelicDef => {
  const name = loca[`Base.Relics.${strip(raw.definition_id)}_Name`]?.[0];
  if (name === undefined) {
    throw new Error(`${raw.definition_id} has no name`);
  }
  const steps = raw.level_data.map((level): RelicStep => {
    const cost = costs.get(level.relic_cost_definition_id);
    if (cost === undefined) {
      throw new Error(`Missing cost ${level.relic_cost_definition_id}`);
    }
    return {
      ability: abilitiesText(level.abilities ?? [], abilities, loca),
      copies: copiesOf(cost, raw.definition_id),
      dust: dustOf(cost),
      level: level.level,
      transcendence: level.ascension_level ?? 0,
    };
  });
  const last = steps.at(-1);
  if (last === undefined || last.copies > 0 || last.dust > 0) {
    // A step's cost pays for the next one, so the last step must be free.
    throw new Error(`${raw.definition_id}: the last step has a cost`);
  }
  const classId = raw.hero_equip_filter?.hero_class_definition_id;
  return {
    class: classId === undefined ? null : strip(classId),
    id: strip(raw.definition_id),
    name,
    rarity: Number(strip(raw.relic_rarity_definition_id)),
    steps,
  };
};

const data: RelicData = {
  relics: rawRelics
    .map(relicDef)
    .toSorted((left, right) => left.name.localeCompare(right.name)),
  version: GAME_VERSION,
};

const outFile = await writeData("relics", data);

process.stdout.write(`relics: ${data.relics.length} relics -> ${outFile}\n`);
