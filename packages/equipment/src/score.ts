/**
 * Scores items and builds for a hero. Every unit choice lives here.
 *
 * A contribution is first turned into "rolls": its value over the potential of its attribute,
 * the value of one average sub roll (so an average sub = 1, a max-level legendary Attack main
 * = 45 / 13.9 ≈ 3.2). Rolls are then weighted by the game's recommendation points for the
 * contribution's unit stat. A score is the sum of weighted rolls; a fit is a score over the best
 * score the hero could get in the same place.
 */
import {
  ATTRIBUTES,
  GROUPS,
  RARITIES,
  SETS,
  attributeById,
  slotAttributes,
} from "./data.ts";
import type { Calc, RarityDef, Weights } from "./data.ts";
import type { OwnedItem } from "./model.ts";
import { activeSets, itemContributions, setContributions } from "./stats.ts";
import type { Contribution, StatMode } from "./stats.ts";

/**
 * One roll of a stat no item attribute rolls (set-only stats: the damage amps, HealGivenAmp,
 * HealTakenAmp, Evasion, ShieldTakenAmp, BasicAttackDamageTakenAmp): counted like a percentage
 * attribute, at the potential of AttackBonus / DefenseBonus (≈ 2.78%). A 5% amp ≈ 1.8 rolls.
 */
export const UNRATED_STAT_ROLL = 0.0278;

/** Stats where less is better: the game's weight rates lowering them (HornedKing's −7.5%). */
const LOWER_IS_BETTER = /DamageTakenAmp$/u;

export const isLowerBetter = (stat: string): boolean =>
  LOWER_IS_BETTER.test(stat);

const ratedRoll = new Map<string, number>();
for (const attribute of ATTRIBUTES) {
  if (attribute.potential !== undefined) {
    ratedRoll.set(`${attribute.stat}:${attribute.calc}`, attribute.potential);
  }
}

/**
 * Value of one roll of a stat boost: the potential of its own attribute, else of the attribute
 * that boosts the same stat the same way (a MULTIPLY Attack set bonus ↔ AttackBonus), else
 * `UNRATED_STAT_ROLL`.
 */
export const rollUnit = (
  stat: string,
  calc: Calc,
  attr: string | null = null
): number => {
  const own = attr === null ? undefined : attributeById(attr)?.potential;
  return own ?? ratedRoll.get(`${stat}:${calc}`) ?? UNRATED_STAT_ROLL;
};

/** A contribution in average rolls, signed so that more is always better. */
export const rolls = (contribution: Contribution): number => {
  const sign = isLowerBetter(contribution.stat) ? -1 : 1;
  return (
    (sign * contribution.value) /
    rollUnit(contribution.stat, contribution.calc, contribution.attr)
  );
};

export const contributionScore = (
  contribution: Contribution,
  weights: Weights
): number => (weights[contribution.stat] ?? 0) * rolls(contribution);

const sumScores = (
  contributions: readonly Contribution[],
  weights: Weights
): number => {
  let total = 0;
  for (const contribution of contributions) {
    total += contributionScore(contribution, weights);
  }
  return total;
};

export const itemScore = (
  item: OwnedItem,
  weights: Weights,
  mode: StatMode
): number => sumScores(itemContributions(item, mode), weights);

/** The score of a set's bonus, earned only when its whole group is the set. */
export const setBonusScore = (setId: string, weights: Weights): number =>
  sumScores(setContributions(setId), weights);

/** Items plus the bonuses of the sets they complete. */
export const buildScore = (
  items: readonly OwnedItem[],
  weights: Weights,
  mode: StatMode
): number => {
  let total = 0;
  for (const item of items) {
    total += itemScore(item, weights, mode);
  }
  for (const set of activeSets(items)) {
    total += setBonusScore(set, weights);
  }
  return total;
};

// Best possible ---------------------------------------------------------------------------

const topRarity = (): RarityDef => {
  const [first, ...rest] = RARITIES;
  if (first === undefined) {
    throw new Error("The game data has no equipment rarities");
  }
  let best = first;
  for (const rarity of rest) {
    if (rarity.id > best.id) {
      best = rarity;
    }
  }
  return best;
};

const TOP_RARITY = topRarity();

const bestItemCache = new WeakMap<Weights, Map<string, number>>();

const weightedRoll = (attr: string, weights: Weights): number => {
  const attribute = attributeById(attr);
  return attribute === undefined ? 0 : (weights[attribute.stat] ?? 0);
};

const computeBestItem = (weights: Weights, slot: string): number => {
  const { main, sub } = slotAttributes(slot);
  const subCount = TOP_RARITY.subUnlocks.length;
  let best = 0;
  for (const mainAttr of main) {
    const attribute = attributeById(mainAttr);
    const value = TOP_RARITY.main[mainAttr]?.at(-1) ?? 0;
    if (attribute !== undefined) {
      const mainScore = contributionScore(
        {
          attr: mainAttr,
          calc: attribute.calc,
          source: "main",
          stat: attribute.stat,
          value,
        },
        weights
      );
      // Each sub at one average roll, all different and none the main attribute.
      const subScores = sub
        .filter((attr) => attr !== mainAttr)
        .map((attr) => weightedRoll(attr, weights))
        .toSorted((left, right) => right - left)
        .slice(0, subCount);
      let total = mainScore;
      for (const score of subScores) {
        total += score;
      }
      best = Math.max(best, total);
    }
  }
  return best;
};

/**
 * Best score an item in the slot could reach for the hero: a legendary at max level with the
 * best allowed main attribute and the best distinct subs at one average roll each.
 */
export const bestItemScore = (weights: Weights, slot: string): number => {
  let bySlot = bestItemCache.get(weights);
  if (bySlot === undefined) {
    bySlot = new Map();
    bestItemCache.set(weights, bySlot);
  }
  let best = bySlot.get(slot);
  if (best === undefined) {
    best = computeBestItem(weights, slot);
    bySlot.set(slot, best);
  }
  return best;
};

/** Best possible items for the group's slots plus the group's best set bonus. */
export const bestGroupScore = (weights: Weights, group: string): number => {
  let total = 0;
  for (const slot of GROUPS.get(group) ?? []) {
    total += bestItemScore(weights, slot);
  }
  let bestBonus = 0;
  for (const set of SETS) {
    if (set.group === group) {
      bestBonus = Math.max(bestBonus, setBonusScore(set.id, weights));
    }
  }
  return total + bestBonus;
};

export const bestBuildScore = (weights: Weights): number => {
  let total = 0;
  for (const group of GROUPS.keys()) {
    total += bestGroupScore(weights, group);
  }
  return total;
};

const ratio = (score: number, best: number): number =>
  best > 0 ? score / best : 0;

/** Item score over the best possible item for the hero in that slot (1 = perfect). */
export const itemFit = (
  item: OwnedItem,
  weights: Weights,
  mode: StatMode
): number =>
  ratio(itemScore(item, weights, mode), bestItemScore(weights, item.slot));

/** Build score over the best possible full build for the hero. */
export const buildFit = (score: number, weights: Weights): number =>
  ratio(score, bestBuildScore(weights));
