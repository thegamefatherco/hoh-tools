/**
 * How strong a hero is in a battle, before equipment, so different heroes can be compared (a fit
 * cannot: it is relative to the hero's own perfect gear). An estimate, not a battle simulation:
 *
 *   strength = tier × growth × matchup
 *
 * The tier is the game's own rating of the hero's kit for the battle mode, the growth is how far
 * level, ascension, awakening and the battle's boosts raised the hero's stats, and the matchup is
 * the colour advantage.
 */
import { GROWTH, heroById, starUpById } from "./data.ts";
import type { GrowthStat, HeroDef, SetBonus } from "./data.ts";
import type { OwnedHero } from "./model.ts";

/** Worth of each tier of the game's hero tier list. A judgement: the game only gives letters. */
export const TIER_VALUES: Readonly<Record<string, number>> = {
  A: 0.85,
  B: 0.7,
  C: 0.55,
  D: 0.4,
  F: 0.25,
  S: 1,
};

/** The tier list used when a battle mode does not rate the hero. */
export const FALLBACK_MODE = "Campaign";
const UNRATED_TIER = "C";

/** How much a perfect build adds, as a share of the hero's strength. A judgement. */
export const GEAR_WEIGHT = 1;

export interface StrengthContext {
  /** The battle's own boosts that apply to the hero. */
  boosts?: readonly SetBonus[];
  /** Damage dealt and taken from colours (1 = even); null when unknown or left out. */
  matchup?: { dealt: number; taken: number } | null;
  /** The game's tier list for the battle: "Campaign", "TeslaStorm" … */
  tierMode: string;
}

/** The definition whose tier, stats and awakenings count: the star-up's once starred up. */
export const strengthDef = (hero: OwnedHero): HeroDef | undefined =>
  (hero.starUpId === null ? undefined : starUpById(hero.starUpId)) ??
  heroById(hero.id);

/** The hero's tier in the mode's list, else in the campaign's, else a middling one. */
export const heroTier = (hero: OwnedHero, tierMode: string): string => {
  for (const def of [strengthDef(hero), heroById(hero.id)]) {
    const tier = def?.tiers[tierMode] ?? def?.tiers[FALLBACK_MODE];
    if (tier !== undefined) {
      return tier;
    }
  }
  return UNRATED_TIER;
};

/** How many times its level 1 value a stat is worth. */
const statGrowth = (
  def: HeroDef,
  hero: OwnedHero,
  stat: GrowthStat,
  boosts: readonly SetBonus[]
): number => {
  const factors = GROWTH[stat];
  let multiplier = 1;
  let flat = 0;
  for (const boost of boosts) {
    if (boost.stat === stat) {
      if (boost.calc === "mul") {
        multiplier += boost.value;
      } else {
        flat += boost.value;
      }
    }
  }
  const scaled =
    1 +
    factors.level * Math.max(hero.level - 1, 0) +
    factors.ascension * hero.ascension;
  return Math.max(scaled * multiplier + flat / def.base[stat], 0);
};

/**
 * Growth of the hero's fighting power since level 1: the geometric mean of offence (attack ×
 * base damage) and survival (defence × hit points).
 */
export const heroGrowth = (
  hero: OwnedHero,
  battleBoosts: readonly SetBonus[] = []
): number => {
  const def = strengthDef(hero);
  if (def === undefined) {
    return 1;
  }
  const boosts = [
    ...def.awakenings.slice(0, hero.awakening).flat(),
    ...battleBoosts,
  ];
  const growth = (stat: GrowthStat): number =>
    statGrowth(def, hero, stat, boosts);
  const offence = growth("Attack") * growth("BaseDamage");
  const survival = growth("Defense") * growth("MaxHitPoints");
  return Math.sqrt(offence * survival);
};

export const heroStrength = (
  hero: OwnedHero,
  { boosts = [], matchup = null, tierMode }: StrengthContext
): number => {
  const tier = TIER_VALUES[heroTier(hero, tierMode)] ?? 0;
  const advantage =
    matchup === null || matchup.taken <= 0
      ? 1
      : Math.sqrt(matchup.dealt / matchup.taken);
  return tier * heroGrowth(hero, boosts) * advantage;
};

/** A hero's share of the team score, wearing gear of the given fit. */
export const gearedStrength = (strength: number, fit: number): number =>
  strength * (1 + GEAR_WEIGHT * fit);
