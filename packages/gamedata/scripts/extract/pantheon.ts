/**
 * Extracts the Pantheon tree of every hero class: layers, nodes, effects and costs.
 *
 * Inputs (gamedesign/, loca/; the exact list is `SOURCES.pantheon` in scripts/sources.ts):
 *   PantheonBlueprintDefinitionDTO.json  layers, costs and requirements per class
 *   PantheonNodeDefinitionDTO.json       stat boosts and abilities per node level
 *   BattleAbilityDefinitionDTO.json      numbers of the ability texts
 *   HeroStarUp/HeroUnitDefinitionDTO.json  stars a hero reaches by starring up
 *   loca/Base.*.json                     names and texts
 *
 * Output: src/pantheon/data.json (see src/pantheon/types.ts).
 *
 * Usage: bun scripts/extract/pantheon.ts (or `bun run update` for every feature)
 */
import type {
  PantheonBoost,
  PantheonData,
  PantheonLayer,
  PantheonNode,
} from "../../src/pantheon/types.ts";
import { abilitiesText } from "../ability-text.ts";
import type { RawAbility } from "../ability-text.ts";
import { GAME_VERSION, sourceReader, writeData } from "../lib.ts";

interface RawRequirement {
  "@type": string;
  allowed_rarities?: string[];
  layer_index?: number;
  min_nodes?: number;
}
interface RawAction {
  costs?: { amount?: string; definition_id: string }[];
  requirements?: RawRequirement[];
}
interface RawLayer {
  layer_index: number;
  node_definition_ids: string[];
  select_node_action: RawAction[];
}
interface RawBlueprint {
  id: string;
  layers: RawLayer[];
}
interface RawBoost {
  calculation?: string;
  source_stats?: string[];
  unit_stat_definition_id: string;
  value?: { raw_value?: string };
}
interface RawNode {
  asset_id?: string;
  id: string;
  levels: { ability_ids?: string[]; stat_boosts?: RawBoost[] }[];
  position: number;
}
interface RawStarUp {
  origin_hero_definition_id: string;
  unit_definition_id: string;
}
interface RawUnit {
  components?: { id?: string }[];
  id: string;
}

const FIXED_POINT_ONE = 65_536;
const PERCENT = 100;
const ICON_PREFIX = /^icon_(?:pantheon|unit)_/u;
const SOURCE_MULTIPLY = "SOURCE_MULTIPLY";

const source = sourceReader("pantheon");

const strip = (id: string): string => id.slice(id.indexOf(".") + 1);

const [rawBlueprints, rawNodes, rawAbilities, rawStarUps, rawUnits, loca] =
  await Promise.all([
    source.gamedesign<RawBlueprint[]>("PantheonBlueprintDefinitionDTO.json"),
    source.gamedesign<RawNode[]>("PantheonNodeDefinitionDTO.json"),
    source.gamedesign<RawAbility[]>("BattleAbilityDefinitionDTO.json"),
    source.gamedesign<RawStarUp[]>("HeroStarUpDefinitionDTO.json"),
    source.gamedesign<RawUnit[]>("HeroUnitDefinitionDTO.json"),
    source.loca(),
  ]);

const nodes = new Map(rawNodes.map((node) => [node.id, node]));
const abilities = new Map(rawAbilities.map((ability) => [ability.id, ability]));
const units = new Map(rawUnits.map((unit) => [unit.id, unit]));

const requireText = (key: string): string => {
  const text = loca[key]?.[0];
  if (text === undefined) {
    throw new Error(`Missing text ${key}`);
  }
  return text;
};

const valueOf = (boost: RawBoost): number =>
  Number(boost.value?.raw_value ?? "0") / FIXED_POINT_ONE;

/** "Attack gains from Relics increase by 50%.": a boost of what other gear gives. */
const sourceBoostText = (boost: RawBoost): string => {
  const sources = boost.source_stats ?? [];
  const isOnly = (part: string): boolean =>
    sources.length > 0 && sources.every((entry) => entry.includes(part));
  let key: string;
  if (isOnly("EQUIPMENT")) {
    key = "PantheonSourceBoostDescEquipment";
  } else if (isOnly("RELICS")) {
    key = "PantheonSourceBoostDescRelic";
  } else {
    throw new Error(`Unknown boost sources ${sources.join(", ")}`);
  }
  return requireText(`Base.HeroPanel.${key}`)
    .replace(
      "{0}",
      requireText(`Base.UnitStats.${boost.unit_stat_definition_id}`)
    )
    .replace("{1}", String(valueOf(boost) * PERCENT));
};

const boostsOf = (raw: RawNode): PantheonBoost[] => {
  const byStat = new Map<string, PantheonBoost>();
  for (const level of raw.levels) {
    for (const boost of level.stat_boosts ?? []) {
      const { calculation } = boost;
      if (calculation !== SOURCE_MULTIPLY) {
        if (
          calculation !== undefined &&
          calculation !== "ADD" &&
          calculation !== "MULTIPLY"
        ) {
          throw new Error(`${raw.id}: unsupported calculation ${calculation}`);
        }
        const calc = calculation === "MULTIPLY" ? "mul" : "add";
        const stat = strip(boost.unit_stat_definition_id);
        const entry = byStat.get(`${stat}:${calc}`) ?? {
          calc,
          label: requireText(`Base.UnitStats.${boost.unit_stat_definition_id}`),
          stat,
          values: [],
        };
        entry.values.push(valueOf(boost));
        byStat.set(`${stat}:${calc}`, entry);
      }
    }
  }
  const boosts = [...byStat.values()];
  if (boosts.some(({ values }) => values.length !== raw.levels.length)) {
    throw new Error(`${raw.id}: a boost is missing on some levels`);
  }
  return boosts;
};

/** "relic_fury", or "stat_AttackSpeed" for an ability that borrows a stat's icon. */
const iconName = (assetId: string | undefined): string | null =>
  assetId?.replace(ICON_PREFIX, "") ?? null;

const nodeDef = (id: string): PantheonNode => {
  const raw = nodes.get(id);
  const [first] = raw?.levels ?? [];
  if (raw === undefined || first === undefined) {
    throw new Error(`Missing Pantheon node ${id}`);
  }
  const texts = [
    ...(first.stat_boosts ?? [])
      .filter((boost) => boost.calculation === SOURCE_MULTIPLY)
      .map(sourceBoostText),
    abilitiesText(first.ability_ids ?? [], abilities, loca),
  ];
  const ability = texts.filter((text) => text !== "").join(" ");
  const boosts = boostsOf(raw);
  if (ability === "" && boosts.length === 0) {
    throw new Error(`${id} has no effect to show`);
  }
  return {
    ability,
    boosts,
    icon: iconName(raw.asset_id),
    id: strip(id),
    maxLevel: raw.levels.length,
    name: requireText(`Base.PantheonNodes.${id}_Name`),
  };
};

const rarityNumber = (id: string): number => Number(strip(id));

const layerDef = (raw: RawLayer): PantheonLayer => {
  const costs = raw.select_node_action.map((action) => {
    const [cost, ...others] = action.costs ?? [];
    if (cost === undefined || others.length > 0) {
      throw new Error(`Layer ${raw.layer_index}: expected one cost per pick`);
    }
    // Costs are stored as negative changes.
    return {
      amount: Math.abs(Number(cost.amount ?? "0")),
      resource: strip(cost.definition_id),
    };
  });
  const [cost] = costs;
  if (
    cost === undefined ||
    costs.some(
      ({ amount, resource }) =>
        amount !== cost.amount || resource !== cost.resource
    )
  ) {
    throw new Error(`Layer ${raw.layer_index}: the cost differs by pick`);
  }
  const requirements = raw.select_node_action[0]?.requirements ?? [];
  const before = requirements.find((entry) => entry.layer_index !== undefined);
  if (before !== undefined && before.layer_index !== raw.layer_index - 1) {
    throw new Error(`Layer ${raw.layer_index} needs a layer not before it`);
  }
  const rarities = requirements
    .flatMap((entry) => entry.allowed_rarities ?? [])
    .map(rarityNumber);
  return {
    cost,
    index: raw.layer_index,
    maxPicks: costs.length,
    minRarity: rarities.length === 0 ? 0 : Math.min(...rarities),
    needsBefore: before?.min_nodes ?? 0,
    nodes: raw.node_definition_ids
      .toSorted(
        (left, right) =>
          (nodes.get(left)?.position ?? 0) - (nodes.get(right)?.position ?? 0)
      )
      .map(nodeDef),
  };
};

const trees = Object.fromEntries(
  rawBlueprints
    .map(
      (blueprint) =>
        [
          strip(blueprint.id),
          blueprint.layers
            .map(layerDef)
            .toSorted((left, right) => left.index - right.index),
        ] as const
    )
    .toSorted(([left], [right]) => left.localeCompare(right))
);

const starUpRarity: Record<string, number> = {};
for (const starUp of rawStarUps) {
  const rarity = units
    .get(starUp.unit_definition_id)
    ?.components?.find(({ id }) => id?.startsWith("unit_rarity."))?.id;
  if (rarity === undefined) {
    throw new Error(`${starUp.unit_definition_id} has no rarity`);
  }
  const heroId = strip(starUp.origin_hero_definition_id);
  starUpRarity[heroId] = Math.max(
    starUpRarity[heroId] ?? 0,
    rarityNumber(rarity)
  );
}

const resources = Object.fromEntries(
  [
    ...new Set(
      Object.values(trees).flatMap((layers) =>
        layers.map(({ cost }) => cost.resource)
      )
    ),
  ]
    .toSorted()
    .map((id) => [id, requireText(`Base.Resources.${id}_Name`)])
);

const data: PantheonData = {
  resources,
  starUpRarity,
  trees,
  version: GAME_VERSION,
};

const outFile = await writeData("pantheon", data);

process.stdout.write(
  `pantheon: ${Object.keys(trees).length} trees, ${Object.keys(starUpRarity).length} star-ups -> ${outFile}\n`
);
