/**
 * Extracts what the event calendar needs to put rewards and portals into words.
 *
 * Inputs (`SOURCES.rewards` in scripts/sources.ts):
 *   gamedesign/AgeDefinitionDTO.json                  the order of the ages
 *   gamedesign/DynamicActionChangeDefinitionDTO.json  rewards that depend on the age or an event
 *   gamedesign/RiftDefinitionDTO.json                 portals and excavation sites
 *   gamedesign/RewardDefinitionDTO.json               what the portals hold, with chances
 *   gamedesign/PityDefinitionDTO.json                 after how many pulls a 5-star is certain
 *   gamedesign/RelicRewardDTO.json                    rewards that grant a relic
 *   loca/Base.Resources, Base.InventoryItems (selection kits), Base.Relics, Base.Rifts
 *
 * Output: src/rewards/data.json (see src/rewards/types.ts).
 *
 * Usage: bun scripts/extract/rewards.ts (or `bun run update` for every feature)
 */
import { compactRewards, withoutType } from "../../src/rewards/compact.ts";
import type { RawReward } from "../../src/rewards/compact.ts";
import type {
  DynamicCase,
  Portal,
  RewardData,
} from "../../src/rewards/types.ts";
import { sourceReader, writeData } from "../lib.ts";

interface RawCase {
  then: { rewards?: RawReward[] };
  when: string;
}
interface RawDynamic {
  id: string;
  mapping: { "@type": string; cases?: RawCase[]; values?: RawCase[] }[];
}
interface RawPortalReward extends RawReward {
  base_data?: { id?: string; rarity?: string };
  components?: { pity_definition_id?: string }[];
  rewards?: RawPortalReward[];
}
interface RawRift {
  actions: {
    action: {
      costs?: { definition_id: string }[];
      rewards?: RawPortalReward[];
    };
  }[];
  definition_id: string;
}

const CITY_AGES_FROM = 1000;
const PERCENT = 100;
const BUILDING_LEVEL = "BuildingLevelDynamicChangeDTO";
const TIER = "HeroTreasureHuntDifficultyDynamicActionChangeDTO";
const RESOURCE_NAME = /^Base\.Resources\.(?:resource\.)?(?<id>.+)_Name$/u;
const KIT_NAME = /^Base\.InventoryItems\.(?<id>.+)_Name$/u;
const STARS: Readonly<Record<string, number>> = {
  Rarity_COMMON: 1,
  Rarity_EPIC: 4,
  Rarity_LEGENDARY: 5,
  Rarity_RARE: 3,
  Rarity_UNCOMMON: 2,
};

const source = sourceReader("rewards");
const [loca, ages, dynamics, rifts, definitions, pities, relicRewards] =
  await Promise.all([
    source.loca(),
    source.gamedesign<{ id: string; order: number }[]>("AgeDefinitionDTO.json"),
    source.gamedesign<RawDynamic[]>("DynamicActionChangeDefinitionDTO.json"),
    source.gamedesign<RawRift[]>("RiftDefinitionDTO.json"),
    source.gamedesign<(RawPortalReward & { id: string })[]>(
      "RewardDefinitionDTO.json"
    ),
    source.gamedesign<{ id: string; poolsize: number }[]>(
      "PityDefinitionDTO.json"
    ),
    source.gamedesign<
      { base_data: { id: string }; relic_definition_id: string }[]
    >("RelicRewardDTO.json"),
  ]);

const namesById = (pattern: RegExp): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(loca).flatMap(([key, names]) => {
      const id = key.match(pattern)?.groups?.id;
      return id === undefined ? [] : [[id, names]];
    })
  );

/** The cases of a dynamic reward; consecutive ages with the same reward become one. */
const casesOf = ({ mapping }: RawDynamic): DynamicCase[] => {
  const cases: DynamicCase[] = [];
  for (const { "@type": type, cases: tiers, values } of mapping) {
    // Nobody is told a reward by the level of a building.
    if (type.endsWith(BUILDING_LEVEL)) {
      continue;
    }
    for (const { then, when } of tiers ?? values ?? []) {
      const rewards = compactRewards(then.rewards ?? []);
      const isRepeated =
        when.startsWith("age.") &&
        JSON.stringify(rewards) === JSON.stringify(cases.at(-1)?.[1]);
      if (!isRepeated) {
        cases.push([type.endsWith(TIER) ? `tier.${when}` : when, rewards]);
      }
    }
  }
  return cases;
};

const definitionById = new Map(definitions.map((entry) => [entry.id, entry]));
const pityById = new Map(pities.map(({ id, poolsize }) => [id, poolsize]));

const resolve = (reward: RawPortalReward): RawPortalReward =>
  definitionById.get(reward.id ?? "") ?? reward;

/** Null for portals without chances, such as the tutorial's. */
const portalOf = (rift: RawRift): Portal | null => {
  const action = rift.actions[0]?.action;
  const [cost] = action?.costs ?? [];
  const [content] = action?.rewards ?? [];
  const chest =
    content === undefined ? undefined : resolve(content).rewards?.[0];
  const names = loca[`Base.Rifts.${rift.definition_id}_Name`];
  if (
    chest?.chances === undefined ||
    cost === undefined ||
    names === undefined
  ) {
    return null;
  }
  const { chances } = chest;
  const total = chances.reduce((sum, chance) => sum + chance, 0);
  const pity = (chest.components ?? []).find(
    ({ pity_definition_id: id }) => id !== undefined
  )?.pity_definition_id;
  return {
    cost: withoutType(cost.definition_id),
    name: names[0] ?? "",
    odds: (chest.rewards ?? []).flatMap((entry, index): Portal["odds"] => {
      const stars = STARS[resolve(entry).base_data?.rarity ?? ""];
      const chance = ((chances[index] ?? 0) * PERCENT) / total;
      return stars === undefined ? [] : [[stars, chance]];
    }),
    pity: pityById.get(pity ?? "") ?? null,
  };
};

const data: RewardData = {
  ages: ages
    .filter(({ order }) => order < CITY_AGES_FROM)
    .toSorted((left, right) => left.order - right.order)
    .map(({ id }) => id),
  dynamic: Object.fromEntries(
    dynamics
      .map((entry) => [withoutType(entry.id), casesOf(entry)] as const)
      .filter(([, cases]) => cases.length > 0)
  ),
  kits: Object.fromEntries(
    Object.entries(namesById(KIT_NAME)).map(([id, names]) => [
      id,
      names[0] ?? "",
    ])
  ),
  portals: Object.fromEntries(
    rifts.flatMap((rift) => {
      const portal = portalOf(rift);
      return portal === null
        ? []
        : [[withoutType(rift.definition_id), portal] as const];
    })
  ),
  relics: Object.fromEntries(
    relicRewards.flatMap(({ base_data: { id }, relic_definition_id }) => {
      const relic = withoutType(relic_definition_id);
      const name = loca[`Base.Relics.${relic}_Name`]?.[0];
      return name === undefined
        ? []
        : [
            [relic, name],
            [withoutType(id), name],
          ];
    })
  ),
  resources: namesById(RESOURCE_NAME),
};

const outFile = await writeData("rewards", data);

process.stdout.write(
  `rewards: ${Object.keys(data.dynamic).length} dynamic rewards, ${Object.keys(data.portals).length} portals -> ${outFile}\n`
);
