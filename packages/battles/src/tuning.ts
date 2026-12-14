/**
 * Tunes a hero's equipment weights (the game's recommendation points per unit stat) for one
 * encounter. These are heuristics, not a battle simulation: each factor is a named multiplier
 * on groups of stats, so the optimizer can show and switch off every one of them. A stat the
 * game gives no weight stays at zero: tuning shifts emphasis, it never invents a need.
 */
import { colorFactor, unitByRef } from "./data.ts";
import type { Battle, Objective } from "./data.ts";

/** Recommendation points per unit stat (same shape as `@hoh-tools/equipment`'s `Weights`). */
export type Weights = Readonly<Record<string, number>>;

export type FactorId = "targets" | "color" | "waves" | "weakness" | "objective";

export const FACTOR_IDS: readonly FactorId[] = [
  "targets",
  "color",
  "waves",
  "weakness",
  "objective",
];

export const FACTOR_NAMES: Readonly<Record<FactorId, string>> = {
  color: "Colour matchup",
  objective: "Battle objective",
  targets: "Number of targets",
  waves: "Waves",
  weakness: "Enemy weaknesses",
};

/** Stats that raise the damage a hero deals. */
export const OFFENCE_STATS: readonly string[] = [
  "Attack",
  "AttackSpeed",
  "AoeDamageAmp",
  "BaseDamage",
  "BasicAttackDamageAmp",
  "BurnDamageAmp",
  "CritChance",
  "CritDamage",
  "DotDamageAmp",
  "SingleTargetDamageAmp",
];

/** Stats that keep a hero alive. */
export const SURVIVAL_STATS: readonly string[] = [
  "BasicAttackDamageTakenAmp",
  "Defense",
  "Evasion",
  "HealTakenAmp",
  "MaxHitPoints",
  "ShieldTakenAmp",
];

/** Enemy kinds that are not fighters: spawners only mark where waves come from. */
const NON_FIGHTER_TYPES = new Set(["Spawner"]);

/** Squads per wave at which AoE and single-target amps are worth what the game says. */
export const REFERENCE_SQUADS = 4;
/** Bounds of the targets factor. */
export const TARGETS_MIN = 0.5;
export const TARGETS_MAX = 1.5;
/** Survival (and healing given) gained per extra wave: HP carries over between waves. */
export const WAVE_SURVIVAL_STEP = 0.15;
/** Offence and survival multipliers for a battle won on time. */
export const TIMED_OFFENCE = 1.2;
export const TIMED_SURVIVAL = 0.9;
/** Survival multiplier when the battle is lost by a gate or ally falling, not the heroes. */
export const PROTECT_SURVIVAL = 0.8;
/** Multipliers below this distance from 1 count as no change. */
const NO_CHANGE = 0.005;

/** Damage-over-time amps a weakness to a status raises. */
const WEAKNESS_STATS: Readonly<Record<string, readonly string[]>> = {
  Bleed: ["DotDamageAmp"],
  Burn: ["BurnDamageAmp", "DotDamageAmp"],
  Poison: ["DotDamageAmp"],
};

export interface EncounterProfile {
  /** A boss fight: dungeon bosses and Tesla Storm. */
  boss: boolean;
  /** Share of the lane's enemies per colour, summing to 1 (empty when unknown). */
  colorShares: Record<string, number>;
  lane: number;
  objective: Objective;
  /** Average enemy squads per wave in the lane; 0 when the waves are spawners. */
  squadsPerWave: number;
  waves: number;
  weaknesses: { percent: number; share: number; status: string }[];
}

export interface Factor {
  id: FactorId;
  /** Multiplier per stat; stats left out are unchanged. */
  multipliers: Record<string, number>;
  /** Why, in a few words: "Boss fight", "Takes 125% from red". */
  reason: string;
}

export interface TunedWeights {
  /** Factors that change something, enabled or not, in `FACTOR_IDS` order. */
  factors: Factor[];
  weights: Weights;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const percent = (value: number): string => `${Math.round(value * 100)}%`;

/** What the hero's lane of the battle looks like. */
export const encounterProfile = (
  battle: Battle,
  lane: number
): EncounterProfile => {
  const colorCounts = new Map<string, number>();
  let squads = 0;
  for (const wave of battle.waves) {
    for (const [ref, , enemyLane] of wave) {
      const unit = unitByRef(ref);
      if (
        enemyLane === lane &&
        unit !== undefined &&
        !NON_FIGHTER_TYPES.has(unit.type)
      ) {
        squads += 1;
        colorCounts.set(unit.color, (colorCounts.get(unit.color) ?? 0) + 1);
      }
    }
  }
  if (squads === 0) {
    for (const preview of battle.previews) {
      if (preview.lane === lane) {
        colorCounts.set(
          preview.color,
          (colorCounts.get(preview.color) ?? 0) + 1
        );
      }
    }
  }
  let total = 0;
  for (const count of colorCounts.values()) {
    total += count;
  }
  const colorShares: Record<string, number> = {};
  for (const [color, count] of colorCounts) {
    colorShares[color] = count / total;
  }
  const waves = Math.max(battle.waves.length, 1);
  return {
    boss: battle.boss,
    colorShares,
    lane,
    objective: battle.objective,
    squadsPerWave: squads / waves,
    waves,
    weaknesses: battle.weaknesses
      .filter((weakness) => weakness.lane === lane)
      .map(({ percent: value, share, status }) => ({
        percent: value,
        share,
        status,
      })),
  };
};

const scaled = (
  stats: readonly string[],
  multiplier: number
): Record<string, number> =>
  Object.fromEntries(stats.map((stat) => [stat, multiplier]));

const targetsFactor = (profile: EncounterProfile): Factor | null => {
  if (profile.boss) {
    return {
      id: "targets",
      multipliers: {
        AoeDamageAmp: TARGETS_MIN,
        SingleTargetDamageAmp: TARGETS_MAX,
      },
      reason: "Boss fight: single-target damage counts most",
    };
  }
  if (profile.squadsPerWave === 0) {
    return null;
  }
  const aoe = clamp(
    profile.squadsPerWave / REFERENCE_SQUADS,
    TARGETS_MIN,
    TARGETS_MAX
  );
  return {
    id: "targets",
    multipliers: {
      AoeDamageAmp: aoe,
      SingleTargetDamageAmp: TARGETS_MIN + TARGETS_MAX - aoe,
    },
    reason: `${profile.squadsPerWave.toFixed(1)} enemy squads per wave`,
  };
};

/** Average damage factors of a hero of this colour against the lane's enemies (1 = even). */
export const colorMatchup = (
  profile: EncounterProfile,
  heroColor: string
): { dealt: number; taken: number } | null => {
  const shares = Object.entries(profile.colorShares);
  if (heroColor === "" || shares.length === 0) {
    return null;
  }
  let dealt = 0;
  let taken = 0;
  for (const [color, share] of shares) {
    dealt += share * colorFactor(heroColor, color);
    taken += share * colorFactor(color, heroColor);
  }
  return { dealt, taken };
};

const colorFactorOf = (
  profile: EncounterProfile,
  heroColor: string
): Factor | null => {
  const matchup = colorMatchup(profile, heroColor);
  if (matchup === null) {
    return null;
  }
  const { dealt, taken } = matchup;
  return {
    id: "color",
    multipliers: {
      ...scaled(OFFENCE_STATS, dealt),
      ...scaled(SURVIVAL_STATS, taken),
    },
    reason: `Deals ${percent(dealt)}, takes ${percent(taken)} against these enemies`,
  };
};

const wavesFactor = (profile: EncounterProfile): Factor | null => {
  if (profile.waves <= 1) {
    return null;
  }
  const survival = 1 + WAVE_SURVIVAL_STEP * (profile.waves - 1);
  return {
    id: "waves",
    multipliers: {
      ...scaled(SURVIVAL_STATS, survival),
      HealGivenAmp: survival,
      InitialFocusInSecondsBonus: 0.5 + 0.5 / profile.waves,
    },
    reason: `${profile.waves} waves: health carries over, starting focus helps once`,
  };
};

const weaknessFactor = (profile: EncounterProfile): Factor | null => {
  if (profile.weaknesses.length === 0) {
    return null;
  }
  const multipliers: Record<string, number> = {};
  for (const weakness of profile.weaknesses) {
    for (const stat of WEAKNESS_STATS[weakness.status] ?? []) {
      multipliers[stat] =
        (multipliers[stat] ?? 1) * (1 + weakness.share * weakness.percent);
    }
  }
  return {
    id: "weakness",
    multipliers,
    reason: profile.weaknesses
      .map(
        (weakness) =>
          `${weakness.status} +${percent(weakness.percent)}${
            WEAKNESS_STATS[weakness.status] === undefined
              ? " (no equipment stat)"
              : ""
          }`
      )
      .join(", "),
  };
};

const objectiveFactor = (profile: EncounterProfile): Factor | null => {
  if (profile.objective === "time") {
    return {
      id: "objective",
      multipliers: {
        ...scaled(OFFENCE_STATS, TIMED_OFFENCE),
        ...scaled(SURVIVAL_STATS, TIMED_SURVIVAL),
      },
      reason: "Stars for finishing fast",
    };
  }
  if (profile.objective === "protect") {
    return {
      id: "objective",
      multipliers: scaled(SURVIVAL_STATS, PROTECT_SURVIVAL),
      reason: "Lost when the gate or ally falls, not the heroes",
    };
  }
  return null;
};

const changes = (factor: Factor | null): factor is Factor =>
  factor !== null &&
  Object.values(factor.multipliers).some(
    (multiplier) => Math.abs(multiplier - 1) > NO_CHANGE
  );

/** Every factor the encounter has for a hero of this colour, in `FACTOR_IDS` order. */
export const encounterFactors = (
  profile: EncounterProfile,
  heroColor: string
): Factor[] =>
  [
    targetsFactor(profile),
    colorFactorOf(profile, heroColor),
    wavesFactor(profile),
    weaknessFactor(profile),
    objectiveFactor(profile),
  ].filter(changes);

/** The hero's weights with every enabled factor applied. */
export const tuneWeights = (
  weights: Weights,
  heroColor: string,
  profile: EncounterProfile,
  disabled: ReadonlySet<FactorId> = new Set()
): TunedWeights => {
  const factors = encounterFactors(profile, heroColor);
  const tuned: Record<string, number> = { ...weights };
  for (const factor of factors) {
    if (!disabled.has(factor.id)) {
      for (const [stat, multiplier] of Object.entries(factor.multipliers)) {
        const weight = tuned[stat];
        if (weight !== undefined) {
          tuned[stat] = weight * multiplier;
        }
      }
    }
  }
  return { factors, weights: tuned };
};
