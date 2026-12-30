/**
 * Which heroes the player's gear is for. A fit compares items for one hero; this compares the
 * heroes, so that an item isn't kept for one nobody will play.
 */
import type { OwnedHero } from "./model.ts";
import {
  FALLBACK_MODE,
  TIER_VALUES,
  heroStrength,
  heroTier,
} from "./strength.ts";

export type HeroPlan =
  /** Wears gear. */
  | "inUse"
  /** Wears none yet, but is strong enough to be worth gearing some day. */
  | "later"
  /** Too weak to keep items for. */
  | "unlikely";

/** What the player decided for a hero, over the automatic plan. */
export type PlanOverride = Exclude<HeroPlan, "inUse">;

/** Overrides by hero id. */
export type PlanOverrides = Readonly<Record<string, PlanOverride>>;

export const NO_PLAN_OVERRIDES: PlanOverrides = {};

/** The lowest tier worth keeping items for before the hero wears any. A judgement. */
export const LATER_MIN_TIER = "B";

const tierValue = (hero: OwnedHero): number =>
  TIER_VALUES[heroTier(hero, FALLBACK_MODE)] ?? 0;

/** The plan without the player's say, from the hero's gear and campaign tier. */
export const automaticPlan = (
  hero: OwnedHero,
  wearsGear: boolean
): HeroPlan => {
  if (wearsGear) {
    return "inUse";
  }
  return tierValue(hero) >= (TIER_VALUES[LATER_MIN_TIER] ?? 0)
    ? "later"
    : "unlikely";
};

/** Strength in the campaign, for any battle. */
const generalStrength = (hero: OwnedHero): number =>
  heroStrength(hero, { tierMode: FALLBACK_MODE });

export const strongestOf = (heroes: readonly OwnedHero[]): number => {
  let strongest = 0;
  for (const hero of heroes) {
    strongest = Math.max(strongest, generalStrength(hero));
  }
  return strongest;
};

/**
 * How much the hero counts, up to 1: what they can become (their tier) or what they already are
 * next to the player's strongest hero, whichever is more.
 */
export const heroWorth = (hero: OwnedHero, strongest: number): number =>
  Math.max(
    tierValue(hero),
    strongest > 0 ? generalStrength(hero) / strongest : 0
  );
