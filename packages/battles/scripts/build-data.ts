/**
 * Extracts the compact battle data the team optimizer needs from the raw game exports.
 *
 * Inputs (game data 1.60.2, read in place: the waves and encounters are too big to copy here):
 *   gamedesign/Encounter, Region, Continent DefinitionDTO.json      campaign, Tesla, historic stages
 *   gamedesign/HeroBattle{,Wave}DefinitionDTO.json                    battles and their enemies
 *   gamedesign/Battlefield{Preset,Lane}DefinitionDTO.json             lanes, hero slots, rules
 *   gamedesign/HeroUnit{,Color}DefinitionDTO.json                     enemy colours, colour factors
 *   gamedesign/HeroBattleConstantsDefinitionDTO.json                  default battle duration
 *   gamedesign/HeroTierListBattleModeDefinitionDTO.json               hero tier lists
 *   loca/by_prefix/Base.{Continents,World,TreasureHuntDifficulties,Ages}.json   display names
 *
 * Treasure Hunt tiers (encounter order, exhaustion) come with the startup response, not the game
 * design; they are read from the negotiation package's copy:
 *   ../negotiation/input/exports/TreasureHuntDifficultiesDTO.json
 *
 * Output: src/generated/battles.json (see src/gamedata-types.ts).
 *
 * Usage: bun scripts/build-data.ts [--gamedesign <dir with gamedesign/ and loca/>]
 *        (default: ../hoh-protos/output/zz0/1.60.2 next to this repository)
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import type {
  Battle,
  BattleBoost,
  BattleData,
  BattleKind,
  Difficulty,
  EnemyTuple,
  HuntTier,
  Lane,
  Objective,
  Stage,
  UnitDef,
  Weakness,
} from "../src/gamedata-types.ts";

interface Typed {
  "@type": string;
}
interface RawFixedPoint {
  raw_value?: string;
}
interface RawEncounter {
  battle_definition_id: string;
  by_difficulty?: Record<string, { battle_definition_id?: string }>;
  id: string;
}
interface RawRegion {
  continent_definition_id: string;
  encounter_definition_id: string[];
  id: string;
}
interface RawContinent {
  id: string;
  world_definition_id: string;
}
interface RawSquadUnit {
  definition_id: string;
  level?: number;
}
interface RawSquad {
  battlefield_slot?: number;
  hero_unit?: RawSquadUnit;
  supporting_unit?: RawSquadUnit;
}
interface RawWave {
  definition_id: string;
  squads?: RawSquad[];
}
interface RawPreview {
  lane_index?: number;
  unit_color_definition_id?: string;
  weakness_percentage?: number;
  weakness_status_effect_id?: string;
}
interface RawSuggestedHero {
  definition_id: string;
}
interface RawComponent extends Typed {
  enemy_previews?: RawPreview[];
  suggested_heroes?: RawSuggestedHero[];
}
interface RawBattle {
  battle_wave_definition_ids: string[];
  battlefield_preset_definition_id: string;
  components?: RawComponent[];
  definition_id: string;
  required_hero_class_ids?: string[];
  required_hero_colors_ids?: string[];
  required_hero_type_ids?: string[];
}
interface RawFilter extends Typed {
  unit_type_definition_id?: string;
}
interface RawCondition extends Typed {
  filter?: RawFilter;
}
interface RawBoostEntry {
  calculation?: string;
  unit_stat_definition_id: string;
  value?: RawFixedPoint;
}
interface RawPreset {
  battle_boosts?: {
    boosts: RawBoostEntry[];
    filter?: {
      hero_definition_id?: string;
      unit_rarity_definition_id?: string;
    };
  }[];
  battle_result_calculation?: Typed;
  definition_id: string;
  lane_definition_ids: string[];
  lose_conditions?: RawCondition[];
  max_battle_duration_override?: string;
}
interface RawSpawnPoint {
  id?: number;
}
interface RawLane {
  definition_id: string;
  enemy_spawn_points?: RawSpawnPoint[];
  lane_index?: number;
  player_hero_slots?: { allowed_hero_class_ids?: string[]; id?: number }[];
}
interface RawUnit {
  id: string;
  unit_color?: string;
  unit_type?: string;
}
interface RawColor {
  damage_factors?: Record<string, RawFixedPoint>;
  id: string;
}
interface RawConstants {
  max_battle_duration?: string;
}
interface RawHuntTier {
  difficulty?: number;
  exhaustion?: number;
  recommended_power: number;
  stages: {
    encounters: { battle_definition_id?: string; encounter_id?: number }[];
    stage?: number;
  }[];
}

type Loca = Record<string, string[]>;

const PACKAGE_ROOT = path.join(import.meta.dirname, "..");
const REPO_ROOT = path.join(PACKAGE_ROOT, "..", "..");
const DEFAULT_SOURCE = path.join(
  REPO_ROOT,
  "..",
  "hoh-protos",
  "output",
  "zz0",
  "1.60.2"
);
const HUNT_FILE = path.join(
  REPO_ROOT,
  "packages",
  "negotiation",
  "input",
  "exports",
  "TreasureHuntDifficultiesDTO.json"
);
const OUT_FILE = path.join(PACKAGE_ROOT, "src", "generated", "battles.json");

const VERSION = "1.60.2";
const FIXED_POINT_ONE = 65_536;
const PERCENT = 100;
const NO_RARITY = 0;

const STARTER_WORLD = "world.Starter";
const TREASURE_HUNT =
  /^Encounter_(?<tier>\d+)_(?<stage>\d+)_(?<number>\d+)(?:_New)?$/u;
const DUNGEON = /^(?<name>\w+?)Dungeon_\d+_Encounter_(?<number>\d+)$/u;
const CAMPAIGN = /^(?<continent>[A-Za-z]+)_(?<region>\d+)_(?<number>\d+)$/u;
const TESLA = /^TeslaStorm(?<color>[A-Za-z]+)_(?<number>\d+)$/u;
const HISTORIC = /^(?<world>[A-Za-z]+)_(?<number>\d+)$/u;
const BOSS_UNIT = /Boss/u;
const SECONDS = /^(?<value>[\d.]+)s$/u;

/** Picker order of the Tesla Storm colours, as the game lists them. */
const TESLA_COLORS = ["Red", "Green", "Blue", "Purple", "Yellow"] as const;

/** Display names the loca lacks. */
const DUNGEON_NAMES: Readonly<Record<string, string>> = {
  AncientEgypt: "Ancient Egypt",
  Scylla: "Scylla",
};

const { values: args } = parseArgs({
  options: { gamedesign: { type: "string" } },
});
const SOURCE = args.gamedesign ?? DEFAULT_SOURCE;
const GAMEDESIGN_DIR = path.join(SOURCE, "gamedesign");
const LOCA_DIR = path.join(SOURCE, "loca", "by_prefix");

const readJson = async <T>(file: string): Promise<T> =>
  JSON.parse(await readFile(file, "utf-8")) as T;

const readExport = <T>(name: string): Promise<T> =>
  readJson<T>(path.join(GAMEDESIGN_DIR, name));

const strip = (id: string): string => id.slice(id.indexOf(".") + 1);

const fixed = (point: RawFixedPoint | undefined): number =>
  Number(point?.raw_value ?? "0") / FIXED_POINT_ONE;

const seconds = (duration: string | undefined): number | undefined => {
  const match = duration === undefined ? null : SECONDS.exec(duration);
  return match?.groups === undefined ? undefined : Number(match.groups.value);
};

const typeName = (typed: Typed): string =>
  typed["@type"].slice(typed["@type"].lastIndexOf("/") + 1);

const [
  rawEncounters,
  rawRegions,
  rawContinents,
  rawBattles,
  rawWaves,
  rawPresets,
  rawLanes,
  rawUnits,
  rawColors,
  [rawConstants],
  rawTierModes,
  rawHuntTiers,
  loca,
] = await Promise.all([
  readExport<RawEncounter[]>("EncounterDefinitionDTO.json"),
  readExport<RawRegion[]>("RegionDefinitionDTO.json"),
  readExport<RawContinent[]>("ContinentDefinitionDTO.json"),
  readExport<RawBattle[]>("HeroBattleDefinitionDTO.json"),
  readExport<RawWave[]>("HeroBattleWaveDefinitionDTO.json"),
  readExport<RawPreset[]>("BattlefieldPresetDefinitionDTO.json"),
  readExport<RawLane[]>("BattlefieldLaneDefinitionDTO.json"),
  readExport<RawUnit[]>("HeroUnitDefinitionDTO.json"),
  readExport<RawColor[]>("HeroUnitColorDefinitionDTO.json"),
  readExport<RawConstants[]>("HeroBattleConstantsDefinitionDTO.json"),
  readExport<{ id: string }[]>("HeroTierListBattleModeDefinitionDTO.json"),
  readJson<RawHuntTier[]>(HUNT_FILE),
  Promise.all(
    [
      "Base.Ages",
      "Base.Continents",
      "Base.TreasureHuntDifficulties",
      "Base.World",
    ].map((file) => readJson<Loca>(path.join(LOCA_DIR, `${file}.json`)))
  ).then((files) => Object.assign({}, ...files) as Loca),
]);

if (rawConstants === undefined) {
  throw new Error("Missing hero battle constants export");
}
const DEFAULT_MAX_DURATION = seconds(rawConstants.max_battle_duration);
if (DEFAULT_MAX_DURATION === undefined) {
  throw new Error("Battle constants have no max_battle_duration");
}

const text = (key: string, fallback: string): string =>
  loca[key]?.[0] ?? fallback;

const LOWER_UPPER = /(?<lower>[a-z])(?<upper>[A-Z])/gu;
const splitCamel = (value: string): string =>
  value.replaceAll(LOWER_UPPER, "$<lower> $<upper>");

const indexBy = <T>(
  list: readonly T[],
  key: (item: T) => string
): Map<string, T> => new Map(list.map((item) => [key(item), item]));

const battleIndex = indexBy(rawBattles, (battle) => battle.definition_id);
const waveIndex = indexBy(rawWaves, (wave) => wave.definition_id);
const presetIndex = indexBy(rawPresets, (preset) => preset.definition_id);
const laneIndex = indexBy(rawLanes, (lane) => lane.definition_id);
const unitIndex = indexBy(rawUnits, (unit) => unit.id);
const continentIndex = indexBy(rawContinents, (continent) => continent.id);

const regionOfEncounter = new Map<string, RawRegion>();
for (const region of rawRegions) {
  for (const encounter of region.encounter_definition_id) {
    regionOfEncounter.set(encounter, region);
  }
}

const lookup = <T>(map: ReadonlyMap<string, T>, id: string): T => {
  const value = map.get(id);
  if (value === undefined) {
    throw new Error(`Missing definition ${id}`);
  }
  return value;
};

// Units ------------------------------------------------------------------------------------

const units: UnitDef[] = [];
const unitSlots = new Map<string, number>();

const unitRef = (definitionId: string, hero: boolean): number => {
  const key = `${definitionId}:${hero}`;
  let ref = unitSlots.get(key);
  if (ref === undefined) {
    const raw = unitIndex.get(definitionId);
    ref = units.length;
    units.push({
      color: raw?.unit_color === undefined ? "neutral" : strip(raw.unit_color),
      hero,
      id: strip(definitionId),
      type: raw?.unit_type === undefined ? "" : strip(raw.unit_type),
    });
    unitSlots.set(key, ref);
  }
  return ref;
};

// Battles ----------------------------------------------------------------------------------

const lanesOf = (
  preset: RawPreset
): { lanes: Lane[]; laneBySlot: Map<number, number> } => {
  const laneBySlot = new Map<number, number>();
  const lanes = preset.lane_definition_ids.map((laneId): Lane => {
    const raw = lookup(laneIndex, laneId);
    const index = raw.lane_index ?? 0;
    for (const point of raw.enemy_spawn_points ?? []) {
      laneBySlot.set(point.id ?? 0, index);
    }
    return {
      index,
      slots: (raw.player_hero_slots ?? []).map((slot) => ({
        classes: (slot.allowed_hero_class_ids ?? []).map(strip),
        id: slot.id ?? 0,
      })),
    };
  });
  return { laneBySlot, lanes };
};

const objectiveOf = (preset: RawPreset): Objective => {
  if (
    preset.battle_result_calculation !== undefined &&
    typeName(preset.battle_result_calculation) === "RemainingTimeCalculationDTO"
  ) {
    return "time";
  }
  const protects = (preset.lose_conditions ?? []).some(
    (condition) => condition.filter?.unit_type_definition_id !== undefined
  );
  return protects ? "protect" : "survive";
};

const boostsOf = (preset: RawPreset): BattleBoost[] =>
  (preset.battle_boosts ?? []).flatMap((entry) =>
    entry.boosts.map((boost): BattleBoost => ({
      calc: boost.calculation === "MULTIPLY" ? "mul" : "add",
      hero:
        entry.filter?.hero_definition_id === undefined
          ? ""
          : strip(entry.filter.hero_definition_id),
      rarity:
        entry.filter?.unit_rarity_definition_id === undefined
          ? NO_RARITY
          : Number(strip(entry.filter.unit_rarity_definition_id)),
      stat: strip(boost.unit_stat_definition_id),
      value: fixed(boost.value),
    }))
  );

/**
 * The lane a previewed enemy fights in. Previews number lanes as the battle screen shows them,
 * which can differ from the spawn lanes (Fall of Troy's previews put the blue defensive
 * barricades on lane 1, yet they spawn on lane 0's row), so the preview's colour picks the lane
 * when exactly one lane fields that colour.
 */
const previewLane = (
  preview: RawPreview,
  waves: readonly (readonly EnemyTuple[])[]
): number => {
  const color =
    preview.unit_color_definition_id === undefined
      ? undefined
      : strip(preview.unit_color_definition_id);
  const lanes = new Set<number>();
  for (const wave of waves) {
    for (const [ref, , lane] of wave) {
      if (color !== undefined && units[ref]?.color === color) {
        lanes.add(lane);
      }
    }
  }
  const [only] = lanes;
  return lanes.size === 1 && only !== undefined
    ? only
    : (preview.lane_index ?? 0);
};

const weaknessesOf = (
  previews: readonly RawPreview[],
  waves: readonly (readonly EnemyTuple[])[]
): Weakness[] => {
  const perLane = new Map<number, number>();
  const counts = new Map<
    string,
    { lane: number; percent: number; status: string; count: number }
  >();
  for (const preview of previews) {
    const lane = previewLane(preview, waves);
    perLane.set(lane, (perLane.get(lane) ?? 0) + 1);
    if (preview.weakness_status_effect_id !== undefined) {
      const status = strip(preview.weakness_status_effect_id);
      const percent = (preview.weakness_percentage ?? 0) / PERCENT;
      const key = `${lane}:${status}:${percent}`;
      const known = counts.get(key) ?? { count: 0, lane, percent, status };
      known.count += 1;
      counts.set(key, known);
    }
  }
  return [...counts.values()].map(({ count, lane, percent, status }) => ({
    lane,
    percent,
    share: count / (perLane.get(lane) ?? count),
    status,
  }));
};

const SUGGESTED_PREFIX = "Unit_";
const suggestedHero = (unitId: string): string => {
  const id = strip(unitId);
  return id.startsWith(SUGGESTED_PREFIX)
    ? id.slice(SUGGESTED_PREFIX.length)
    : id;
};

const buildBattle = (battleId: string): Battle => {
  const raw = lookup(battleIndex, battleId);
  const preset = lookup(presetIndex, raw.battlefield_preset_definition_id);
  const { laneBySlot, lanes } = lanesOf(preset);
  const components = raw.components ?? [];
  const component = (name: string): RawComponent | undefined =>
    components.find((entry) => typeName(entry) === name);

  const waves = raw.battle_wave_definition_ids.map((waveId) =>
    (lookup(waveIndex, waveId).squads ?? []).flatMap((squad): EnemyTuple[] => {
      const hero = squad.hero_unit !== undefined;
      const unit = squad.hero_unit ?? squad.supporting_unit;
      if (unit === undefined) {
        return [];
      }
      return [
        [
          unitRef(unit.definition_id, hero),
          unit.level ?? 0,
          laneBySlot.get(squad.battlefield_slot ?? 0) ?? 0,
        ],
      ];
    })
  );

  const previews = component("EnemyPreviewComponentDTO")?.enemy_previews ?? [];
  const boss =
    component("BattleBossComponentDTO") !== undefined ||
    waves.some((wave) =>
      wave.some(([ref]) => BOSS_UNIT.test(units[ref]?.id ?? ""))
    );

  return {
    boosts: boostsOf(preset),
    boss,
    id: strip(battleId),
    lanes,
    maxDuration:
      seconds(preset.max_battle_duration_override) ?? DEFAULT_MAX_DURATION,
    objective: objectiveOf(preset),
    requiredClasses: (raw.required_hero_class_ids ?? []).map(strip),
    requiredColors: (raw.required_hero_colors_ids ?? []).map(strip),
    requiredTypes: (raw.required_hero_type_ids ?? []).map(strip),
    suggested: (
      component("BattleSuggestionComponentDTO")?.suggested_heroes ?? []
    ).map((hero) => suggestedHero(hero.definition_id)),
    waves,
    previews: previews.map((preview) => ({
      color:
        preview.unit_color_definition_id === undefined
          ? "neutral"
          : strip(preview.unit_color_definition_id),
      lane: previewLane(preview, waves),
    })),
    weaknesses: weaknessesOf(previews, waves),
  };
};

// Stages -----------------------------------------------------------------------------------

const DIFFICULTIES: Readonly<Record<string, Difficulty>> = {
  "difficulty.Hard": "Hard",
  "difficulty.Normal": "Normal",
};

const stages: Stage[] = [];
const battleIds = new Set<string>();

const addStage = (stage: Stage): void => {
  for (const battleId of Object.values(stage.battles)) {
    if (battleId !== undefined) {
      battleIds.add(battleId);
    }
  }
  stages.push(stage);
};

const ORDER_STEP = 1000;

/** The tier list for battles without one of their own (dungeons). */
const DEFAULT_TIER_MODE = "Campaign";
const TIER_MODES = new Set(rawTierModes.map((mode) => strip(mode.id)));

const tierMode = (mode: string): string => {
  if (!TIER_MODES.has(mode)) {
    throw new Error(`The game has no hero tier list for ${mode}`);
  }
  return mode;
};

const encounterStage = (
  encounter: RawEncounter
): Omit<Stage, "battles" | "id"> => {
  const id = strip(encounter.id);
  const region = lookup(regionOfEncounter, encounter.id);
  const continent = lookup(continentIndex, region.continent_definition_id);
  const continentId = strip(continent.id);

  const tesla = TESLA.exec(id)?.groups;
  if (tesla !== undefined) {
    const colorIndex = TESLA_COLORS.indexOf(
      tesla.color as (typeof TESLA_COLORS)[number]
    );
    return {
      group: "Tesla Storm",
      kind: "teslaStorm",
      label: `${tesla.color} ${tesla.number}`,
      order: colorIndex * ORDER_STEP + Number(tesla.number),
      tierMode: tierMode("TeslaStorm"),
    };
  }
  if (continent.world_definition_id === STARTER_WORLD) {
    const campaign = CAMPAIGN.exec(id)?.groups;
    if (campaign === undefined) {
      throw new Error(`Unexpected campaign encounter ${id}`);
    }
    return {
      group: text(
        `Base.Continents.continent.${continentId}_Name`,
        splitCamel(continentId)
      ),
      kind: "campaign",
      label: `${campaign.region}-${campaign.number}`,
      order: Number(campaign.region) * ORDER_STEP + Number(campaign.number),
      tierMode: tierMode(DEFAULT_TIER_MODE),
    };
  }
  const historic = HISTORIC.exec(id)?.groups;
  if (historic === undefined) {
    throw new Error(`Unexpected encounter ${id}`);
  }
  return {
    group: text(
      `Base.World.${historic.world}_Name`,
      splitCamel(historic.world)
    ),
    kind: "historic",
    label: `Stage ${historic.number}`,
    order: Number(historic.number),
    tierMode: tierMode(historic.world),
  };
};

for (const encounter of rawEncounters) {
  const battles: Partial<Record<Difficulty, string>> = {};
  for (const [difficultyId, entry] of Object.entries(
    encounter.by_difficulty ?? {}
  )) {
    const difficulty = DIFFICULTIES[difficultyId];
    if (difficulty !== undefined) {
      battles[difficulty] =
        entry.battle_definition_id ?? encounter.battle_definition_id;
    }
  }
  battles.Normal ??= encounter.battle_definition_id;
  addStage({
    battles,
    id: strip(encounter.id),
    ...encounterStage(encounter),
  });
}

const huntTierName = (tier: number): string =>
  text(
    `Base.TreasureHuntDifficulties.Difficulty_${tier}_Name`,
    `Tier ${tier + 1}`
  );

const byNumber =
  <T>(key: (entry: T) => number) =>
  (left: T, right: T): number =>
    key(left) - key(right);

const huntTiers = rawHuntTiers
  .map((raw): HuntTier => ({
    exhaustion: raw.exhaustion ?? 0,
    name: huntTierName(raw.difficulty ?? 0),
    recommendedPower: raw.recommended_power,
    stages: raw.stages
      .toSorted(byNumber((stage) => stage.stage ?? 0))
      .map((stage) =>
        stage.encounters
          .map((encounter) => ({
            battle:
              encounter.battle_definition_id === undefined
                ? null
                : strip(encounter.battle_definition_id),
            id: encounter.encounter_id ?? 0,
          }))
          .toSorted(byNumber((encounter) => encounter.id))
      ),
    tier: raw.difficulty ?? 0,
  }))
  .toSorted(byNumber((entry) => entry.tier));

/** The number the game shows for each Treasure Hunt battle: ids count something else. */
const huntNumbers = new Map(
  huntTiers.flatMap((tier) =>
    tier.stages
      .flat()
      .flatMap((encounter): [string, number][] =>
        encounter.battle === null ? [] : [[encounter.battle, encounter.id + 1]]
      )
  )
);

const otherStage = (battleId: string): Stage | undefined => {
  const id = strip(battleId);
  const treasure = TREASURE_HUNT.exec(id)?.groups;
  if (treasure !== undefined) {
    const tier = Number(treasure.tier);
    const stage = Number(treasure.stage) + 1;
    const number = huntNumbers.get(id);
    if (number === undefined) {
      // A leftover battle no tier plays.
      return undefined;
    }
    return {
      battles: { Normal: battleId },
      group: `Treasure Hunt · ${huntTierName(tier)}`,
      id,
      kind: "treasureHunt",
      label: `Stage ${stage} · ${number}`,
      order: stage * ORDER_STEP + number,
      tierMode: tierMode("ATH"),
    };
  }
  const dungeon = DUNGEON.exec(id)?.groups;
  if (dungeon !== undefined) {
    const name =
      dungeon.name === "AncientEgypt"
        ? text("Base.Ages.AncientEgyptEvent_Name", "Ancient Egypt")
        : (DUNGEON_NAMES[dungeon.name] ?? splitCamel(dungeon.name));
    return {
      battles: { Normal: battleId },
      group: `${name} dungeon`,
      id,
      kind: "dungeon",
      label: `Encounter ${dungeon.number}`,
      order: Number(dungeon.number),
      tierMode: tierMode(DEFAULT_TIER_MODE),
    };
  }
  return undefined;
};

for (const raw of rawBattles) {
  if (!battleIds.has(raw.definition_id)) {
    const stage = otherStage(raw.definition_id);
    if (stage !== undefined) {
      addStage(stage);
    }
  }
}

const KIND_ORDER: readonly BattleKind[] = [
  "campaign",
  "historic",
  "teslaStorm",
  "dungeon",
  "treasureHunt",
];

stages.sort(
  (left, right) =>
    KIND_ORDER.indexOf(left.kind) - KIND_ORDER.indexOf(right.kind) ||
    left.group.localeCompare(right.group, "en", { numeric: true }) ||
    left.order - right.order
);

const battles: Battle[] = [...battleIds]
  .toSorted()
  .map(buildBattle)
  .filter((battle) => battle.lanes.some((lane) => lane.slots.length > 0));
const kept = new Set(battles.map((battle) => battle.id));
const keptStages = stages.filter((stage) =>
  Object.values(stage.battles).every(
    (battleId) => battleId !== undefined && kept.has(strip(battleId))
  )
);
for (const stage of keptStages) {
  for (const [difficulty, battleId] of Object.entries(stage.battles)) {
    if (battleId !== undefined) {
      stage.battles[difficulty as Difficulty] = strip(battleId);
    }
  }
}

for (const id of huntNumbers.keys()) {
  if (!kept.has(id)) {
    throw new Error(`Treasure Hunt battle ${id} is missing`);
  }
}

const colorFactors: Record<string, Record<string, number>> = {};
for (const color of rawColors) {
  const factors: Record<string, number> = {};
  for (const [defender, value] of Object.entries(color.damage_factors ?? {})) {
    factors[strip(defender)] = fixed(value);
  }
  colorFactors[strip(color.id)] = factors;
}

const data: BattleData = {
  battles,
  colorFactors,
  defaultMaxDuration: DEFAULT_MAX_DURATION,
  huntTiers,
  stages: keptStages,
  units,
  version: VERSION,
};

await mkdir(path.dirname(OUT_FILE), { recursive: true });
await writeFile(OUT_FILE, `${JSON.stringify(data)}\n`);

const byKind = new Map<BattleKind, number>();
for (const stage of keptStages) {
  byKind.set(stage.kind, (byKind.get(stage.kind) ?? 0) + 1);
}
console.log(
  `Wrote ${battles.length} battles, ${keptStages.length} stages (${[...byKind]
    .map(([kind, count]) => `${count} ${kind}`)
    .join(
      ", "
    )}), ${units.length} units to ${path.relative(REPO_ROOT, OUT_FILE)}`
);
