import type {
  Battle,
  BattleBoost,
  BattleData,
  BattleKind,
  Difficulty,
  HuntTier,
  Lane,
  Stage,
  UnitDef,
} from "./gamedata-types.ts";
import battlesJson from "./generated/battles.json" with { type: "json" };

export type {
  Battle,
  BattleBoost,
  BattleData,
  BattleKind,
  Difficulty,
  EnemyTuple,
  HeroSlot,
  HuntEncounter,
  HuntTier,
  Lane,
  Objective,
  Stage,
  UnitDef,
  Weakness,
} from "./gamedata-types.ts";

// The JSON import widens the literal unions; `scripts/build-data.ts` guarantees the shape.
export const BATTLE_DATA = battlesJson as unknown as BattleData;

export const BATTLES: readonly Battle[] = BATTLE_DATA.battles;
export const STAGES: readonly Stage[] = BATTLE_DATA.stages;
export const UNITS: readonly UnitDef[] = BATTLE_DATA.units;
/** Treasure Hunt difficulties, easiest first. */
export const HUNT_TIERS: readonly HuntTier[] = BATTLE_DATA.huntTiers;

const BATTLE_INDEX = new Map(BATTLES.map((battle) => [battle.id, battle]));
const STAGE_INDEX = new Map(STAGES.map((stage) => [stage.id, stage]));

export const battleById = (id: string): Battle | undefined =>
  BATTLE_INDEX.get(id);
export const stageById = (id: string): Stage | undefined => STAGE_INDEX.get(id);

export const huntTier = (tier: number): HuntTier | undefined =>
  HUNT_TIERS.find((entry) => entry.tier === tier);

export const unitByRef = (ref: number): UnitDef | undefined => UNITS[ref];

/** Kinds in picker order, with their headings. */
export const BATTLE_KINDS: readonly { id: BattleKind; label: string }[] = [
  { id: "campaign", label: "Campaign" },
  { id: "historic", label: "Historic battles" },
  { id: "teslaStorm", label: "Tesla Storm" },
  { id: "dungeon", label: "Dungeons" },
  { id: "treasureHunt", label: "Treasure Hunt" },
];

export const DIFFICULTIES: readonly Difficulty[] = ["Normal", "Hard"];

/** The stage's battle at a difficulty, falling back to Normal. */
export const stageBattle = (
  stage: Stage,
  difficulty: Difficulty
): Battle | undefined => {
  const id = stage.battles[difficulty] ?? stage.battles.Normal;
  return id === undefined ? undefined : battleById(id);
};

/** "Panganea 7-6", "Fall of Troy · Stage 3", "Treasure Hunt · Rookie I · Stage 1 · 3". */
export const stageLabel = (stage: Stage): string =>
  stage.kind === "campaign"
    ? `${stage.group} ${stage.label}`
    : `${stage.group} · ${stage.label}`;

/** Damage factor of an attacker colour on a defender colour (0.75, 1 or 1.25). */
export const colorFactor = (attacker: string, defender: string): number =>
  BATTLE_DATA.colorFactors[attacker]?.[defender] ?? 1;

/** The lane a hero slot belongs to. */
export const laneOfSlot = (battle: Battle, slotId: number): Lane | undefined =>
  battle.lanes.find((lane) => lane.slots.some((slot) => slot.id === slotId));

/** Battle boosts that apply to a hero of the given unit rarity. */
export const heroBoosts = (
  battle: Battle,
  heroId: string,
  rarity: number
): BattleBoost[] =>
  battle.boosts.filter(
    (boost) =>
      (boost.hero === "" || boost.hero === heroId) &&
      (boost.rarity === 0 || boost.rarity === rarity)
  );
