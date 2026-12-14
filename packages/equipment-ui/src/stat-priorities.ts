/**
 * The player's say in what a hero's gear should go for. The game recommends points per stat for
 * every hero (`heroWeights`); a level per stat scales them. Only levels that differ from the
 * game's recommendation are kept, so everything else follows the game data.
 */
import { heroById, heroWeights } from "@hoh-tools/equipment/data";
import type { Weights } from "@hoh-tools/equipment/data";
import type { OwnedHero } from "@hoh-tools/equipment/model";

export type StatLevelId = "ignore" | "low" | "normal" | "high" | "top";

export interface StatLevel {
  id: StatLevelId;
  label: string;
  /** What the game's points for the stat are multiplied by. */
  multiplier: number;
}

export const STAT_LEVELS: readonly StatLevel[] = [
  { id: "ignore", label: "Ignore", multiplier: 0 },
  { id: "low", label: "Low", multiplier: 0.5 },
  { id: "normal", label: "Normal", multiplier: 1 },
  { id: "high", label: "High", multiplier: 2 },
  { id: "top", label: "Top", multiplier: 4 },
];

/** The game's recommendation as it is. */
export const DEFAULT_STAT_LEVEL: StatLevelId = "normal";

const LEVEL_INDEX: ReadonlyMap<unknown, StatLevel> = new Map(
  STAT_LEVELS.map((level) => [level.id, level])
);

/** Levels by stat id; stats left out are at the game's recommendation. */
export type StatLevels = Readonly<Record<string, StatLevelId>>;

/** Levels by hero id; heroes left out follow the game's recommendation. */
export type StatPriorities = Readonly<Record<string, StatLevels>>;

export const NO_STAT_LEVELS: StatLevels = {};

export interface RecommendedStat {
  /** The game's points for one average roll of the stat. */
  points: number;
  stat: string;
}

/**
 * The stats the game recommends for a hero, most points first. Stats without points are left
 * out: they do nothing for the hero, whatever the level.
 */
export const recommendedStats = (hero: OwnedHero): RecommendedStat[] =>
  Object.entries(heroWeights(hero))
    .filter(([, points]) => points > 0)
    .map(([stat, points]) => ({ points, stat }))
    .toSorted(
      (left, right) =>
        right.points - left.points || left.stat.localeCompare(right.stat)
    );

export const statLevel = (levels: StatLevels, stat: string): StatLevelId =>
  levels[stat] ?? DEFAULT_STAT_LEVEL;

/** The game's points with the player's levels applied; the originals are left alone. */
export const applyStatLevels = (
  weights: Weights,
  levels: StatLevels
): Weights =>
  Object.fromEntries(
    Object.entries(weights).map(([stat, points]) => [
      stat,
      points * (LEVEL_INDEX.get(statLevel(levels, stat))?.multiplier ?? 1),
    ])
  );

/** The priorities with a hero back at the game's recommendation. */
export const resetHeroStats = (
  priorities: StatPriorities,
  heroId: string
): StatPriorities =>
  Object.fromEntries(
    Object.entries(priorities).filter(([id]) => id !== heroId)
  );

/** The priorities with one stat of a hero at a level. */
export const setStatLevel = (
  priorities: StatPriorities,
  heroId: string,
  stat: string,
  level: StatLevelId
): StatPriorities => {
  const levels = Object.fromEntries(
    Object.entries(priorities[heroId] ?? NO_STAT_LEVELS).filter(
      ([id]) => id !== stat
    )
  );
  if (level !== DEFAULT_STAT_LEVEL) {
    levels[stat] = level;
  }
  const others = resetHeroStats(priorities, heroId);
  return Object.keys(levels).length === 0
    ? others
    : { ...others, [heroId]: levels };
};

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Saved priorities, without the heroes, stats and levels that are unknown. */
export const parseStatPriorities = (value: unknown): StatPriorities => {
  let priorities: StatPriorities = {};
  if (!isRecord(value)) {
    return priorities;
  }
  for (const [heroId, levels] of Object.entries(value)) {
    const known = heroById(heroId)?.weights;
    if (known !== undefined && isRecord(levels)) {
      for (const [stat, id] of Object.entries(levels)) {
        const level = LEVEL_INDEX.get(id);
        if (level !== undefined && Object.hasOwn(known, stat)) {
          priorities = setStatLevel(priorities, heroId, stat, level.id);
        }
      }
    }
  }
  return priorities;
};
