/**
 * Compact game data extracted from the raw exports by `scripts/build-data.ts`.
 * Ids are stripped of their prefixes: slots "Hand", groups "Armament", sets "Maori",
 * attributes "AttackBonus" (`stat_attribute.`), stats "Attack" (`unit_stat.`), heroes "Menes"
 * (`hero.`), star-ups "WilliamTellLegendary" (`hero_star_up.`), classes "Healer" (`hero_class.`).
 * Rarities are numbers: 2 Uncommon, 3 Rare, 4 Epic, 5 Legendary.
 */

/** How a boost applies to its unit stat: added flat, or as a percentage multiplier. */
export type Calc = "add" | "mul";

export interface SlotDef {
  group: string;
  id: string;
  /** In-game display order (Hand 1 … Ring 5). */
  order: number;
}

export interface AttributeDef {
  calc: Calc;
  id: string;
  /** Value of one average sub roll, from the game's recommendation config. */
  potential?: number;
  stat: string;
  /** Value of a sub roll of 1.0 (`rolled_value` is a fraction of it). */
  subMax?: number;
}

export interface SetBonus {
  calc: Calc;
  stat: string;
  value: number;
}

export interface SetDef {
  bonuses: SetBonus[];
  group: string;
  id: string;
  tier: number;
}

export interface RarityDef {
  id: number;
  /** Main attribute value by attribute, indexed by level - 1. */
  main: Record<string, number[]>;
  maxLevel: number;
  /** Embers received when selling, indexed by level - 1. */
  sale: number[];
  /** Levels at which the sub attributes unlock, in order. */
  subUnlocks: number[];
}

export interface SlotAttributes {
  main: string[];
  sub: string[];
}

/** Recommendation points per unit stat. */
export type Weights = Record<string, number>;

/** Hero element colours, in the game's display order. */
export const HERO_COLORS = [
  "red",
  "green",
  "blue",
  "purple",
  "yellow",
] as const;

/** A hero's element colour (`unit_color.red` -> "red"); "" when unknown. */
export type HeroColor = (typeof HERO_COLORS)[number] | "";

/** The stats that grow with a hero's level and ascension. */
export const GROWTH_STATS = [
  "Attack",
  "BaseDamage",
  "Defense",
  "MaxHitPoints",
] as const;

export type GrowthStat = (typeof GROWTH_STATS)[number];

/** What a stat gains per level above 1 and per ascension, as a fraction of its base. */
export interface GrowthDef {
  ascension: number;
  level: number;
}

export interface HeroDef {
  /** The stat boosts each awakening level adds, first level first. */
  awakenings: SetBonus[][];
  /** Stats at level 1, before any ascension. */
  base: Record<GrowthStat, number>;
  class: string;
  color: HeroColor;
  id: string;
  /** Hero unit rarity (`unit_rarity.N`), 0 when unknown. */
  rarity: number;
  /** The game's tier ("S" … "F") by battle mode ("Campaign", "TeslaStorm"); modes may lack it. */
  tiers: Record<string, string>;
  /** "Ranged", "Cavalry" … (`unit_type.`). */
  unitType: string;
  /** Empty when the game has no recommendation for the hero. */
  weights: Weights;
}

export interface GameData {
  /** Most items a player may own. */
  cap: number;
  /** Least relative gain for the game's auto-equip to swap a piece. */
  autoEquipMinGain: number;
  attributes: AttributeDef[];
  growth: Record<GrowthStat, GrowthDef>;
  heroes: HeroDef[];
  /** Loca strings used by the package, keyed by their loca key. */
  names: Record<string, string>;
  rarities: RarityDef[];
  sets: SetDef[];
  slotAttributes: Record<string, SlotAttributes>;
  slots: SlotDef[];
  starUps: HeroDef[];
  /** Least fit for the game's "thumbs up" on an item. */
  thumbsUpMinFit: number;
  /** Game data version the exports come from. */
  version: string;
}
