/**
 * Compact battle data extracted from the raw exports by `scripts/build-data.ts`.
 * Ids are stripped of their prefixes: battles "VolcanicJungle_5_7" (`hero_battle.`), heroes
 * "Odysseus" (`hero.`), classes "Healer" (`hero_class.`), stats "Attack" (`unit_stat.`),
 * colours "red" (`unit_color.`), units "Unit_Leonidas" (`unit.`).
 */

export type BattleKind =
  | "campaign"
  | "teslaStorm"
  | "historic"
  | "treasureHunt"
  | "dungeon";

export type Difficulty = "Normal" | "Hard";

/** What wins the stars: keeping heroes alive, finishing fast, or protecting a gate or ally. */
export type Objective = "survive" | "time" | "protect";

export interface HeroSlot {
  /** Classes the slot accepts; empty for any. */
  classes: string[];
  id: number;
}

export interface Lane {
  index: number;
  slots: HeroSlot[];
}

/** An enemy squad kind, shared by every wave that fields it. */
export interface UnitDef {
  /** "red", "green", "blue", "purple", "yellow" or "neutral". */
  color: string;
  /** Fielded as a hero (true) or a supporting squad (false). */
  hero: boolean;
  id: string;
  /** "Ranged", "Melee", "Gate", "Ally" … */
  type: string;
}

/** `[unit index into BattleData.units, level, lane index]`. */
export type EnemyTuple = [number, number, number];

export interface Weakness {
  lane: number;
  /** Bonus damage the weak enemies take, as a fraction (0.3 = 30%). */
  percent: number;
  /** Share of the lane's previewed enemies that have it, in [0, 1]. */
  share: number;
  /** "Poison", "Bleed", "Burn", "Stun". */
  status: string;
}

export interface BattleBoost {
  calc: "add" | "mul";
  hero: string;
  /** Hero unit rarity the boost needs, or 0 for any. */
  rarity: number;
  stat: string;
  value: number;
}

export interface Battle {
  boosts: BattleBoost[];
  /** A dungeon boss, or a lone boss unit (Tesla Storm). */
  boss: boolean;
  id: string;
  lanes: Lane[];
  /** Seconds. */
  maxDuration: number;
  objective: Objective;
  /** Enemies the battle screen previews: the only colours known when the waves are spawners. */
  previews: { color: string; lane: number }[];
  /** Classes, colours and unit types the battle's heroes must be of; empty for any. */
  requiredClasses: string[];
  requiredColors: string[];
  requiredTypes: string[];
  /** Hero ids the game suggests. */
  suggested: string[];
  waves: EnemyTuple[][];
  weaknesses: Weakness[];
}

/** One entry of the battle picker: an encounter, or a battle with no encounter around it. */
export interface Stage {
  /** Battle id per difficulty; non-campaign stages only have Normal. */
  battles: Partial<Record<Difficulty, string>>;
  /** Picker heading: continent, event or difficulty tier. */
  group: string;
  id: string;
  kind: BattleKind;
  label: string;
  /** Sort key within the group. */
  order: number;
  /** The game's hero tier list for the stage: "Campaign", "TeslaStorm", "ATH", "FallOfTroy" … */
  tierMode: string;
}

/** One encounter of a Treasure Hunt stage. */
export interface HuntEncounter {
  /** The battle (and stage) id, or null for a negotiation (a healing shrine). */
  battle: string | null;
  /** 0-based within the stage; the game shows it plus one. */
  id: number;
}

/** A Treasure Hunt difficulty: its stages are played in order, encounter by encounter. */
export interface HuntTier {
  /** Battles a hero is exhausted for after a battle. */
  exhaustion: number;
  /** "Rookie I". */
  name: string;
  recommendedPower: number;
  /** Encounters per stage, in order. */
  stages: HuntEncounter[][];
  /** 0-based difficulty, as the game counts it. */
  tier: number;
}

export interface BattleData {
  battles: Battle[];
  /** Damage factor of an attacker colour on a defender colour; missing pairs are 1. */
  colorFactors: Record<string, Record<string, number>>;
  /** Seconds a battle lasts when its preset sets none. */
  defaultMaxDuration: number;
  /** Treasure Hunt difficulties, easiest first. */
  huntTiers: HuntTier[];
  stages: Stage[];
  units: UnitDef[];
  version: string;
}
