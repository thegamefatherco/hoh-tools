/**
 * What a Treasure Hunt tier asks for and what the player has for it: its battles in order, how
 * much each one demands, how strong every hero is in every battle, and when a hero may fight
 * again. No React here, so it can be tested.
 */
import {
  battleById,
  heroBoosts,
  stageById,
  unitByRef,
} from "@hoh-tools/battles/data";
import type { Battle, HuntTier } from "@hoh-tools/battles/data";
import { colorMatchup, encounterProfile } from "@hoh-tools/battles/tuning";
import { currentBuild } from "@hoh-tools/equipment/builds";
import { heroById, heroWeights } from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import { buildFit, buildScore } from "@hoh-tools/equipment/score";
import {
  FALLBACK_MODE,
  gearedStrength,
  heroStrength,
  strengthDef,
} from "@hoh-tools/equipment/strength";

/**
 * Battles a hero rests for beyond the tier's exhaustion. At 0 a hero used in battle 1 of an
 * Exhaustion 5 tier is free again in battle 6; at 1, in battle 7.
 */
export const EXTRA_REST = 0;

/** How many regular squads an enemy hero counts for. A judgement: the game gives no number. */
export const ENEMY_HERO_WEIGHT = 3;

/** The player's progress in one Treasure Hunt event, as `@hoh-tools/protobufs` reads it. */
export interface HuntProgressLike {
  defeated: readonly string[];
  encounter: number;
  endsAt: number;
  eventId: string;
  exhausted: Readonly<Record<string, number>>;
  stage: number;
  startsAt: number;
  tier: number;
}

/** Progress with the time it was read. */
export type StoredHunt = HuntProgressLike & { readAt: number };

export interface HuntBattle {
  battle: Battle;
  /** How hard the battle is next to the tier's average one (1). */
  demand: number;
  /** Enemy heroes by id, without repeats. */
  enemyHeroes: string[];
  /** The number the game shows. */
  encounter: number;
  /** Position among the tier's battles, from 0. */
  index: number;
  /** 0-based. */
  stage: number;
}

/** Where to start planning, and who is out at first. */
export interface HuntStart {
  /** Index of the first battle to plan. */
  from: number;
  /** First battle index each resting or defeated hero may fight in. */
  freeFrom: ReadonlyMap<string, number>;
}

export const WHOLE_TIER: HuntStart = { from: 0, freeFrom: new Map() };

const UNIT_PREFIX = "Unit_";

const enemyHeroId = (unitId: string): string =>
  unitId.startsWith(UNIT_PREFIX) ? unitId.slice(UNIT_PREFIX.length) : unitId;

const enemies = (
  battle: Battle
): { color: string; hero: string | null; level: number; weight: number }[] =>
  battle.waves.flat().flatMap(([ref, level]) => {
    const unit = unitByRef(ref);
    return unit === undefined
      ? []
      : [
          {
            color: unit.color,
            hero: unit.hero ? enemyHeroId(unit.id) : null,
            level,
            weight: unit.hero ? ENEMY_HERO_WEIGHT : 1,
          },
        ];
  });

/** The tier's battles in playing order, without its negotiations. */
export const huntBattles = (tier: HuntTier): HuntBattle[] => {
  const battles: HuntBattle[] = [];
  let total = 0;
  for (const [stage, encounters] of tier.stages.entries()) {
    for (const { battle: id, id: encounter } of encounters) {
      const battle = id === null ? undefined : battleById(id);
      if (battle !== undefined) {
        let demand = 0;
        const heroes = new Set<string>();
        for (const enemy of enemies(battle)) {
          demand += enemy.level * enemy.weight;
          if (enemy.hero !== null) {
            heroes.add(enemy.hero);
          }
        }
        total += demand;
        battles.push({
          battle,
          demand,
          encounter: encounter + 1,
          enemyHeroes: [...heroes],
          index: battles.length,
          stage,
        });
      }
    }
  }
  const average = total / battles.length;
  return battles.map((entry) => ({ ...entry, demand: entry.demand / average }));
};

/** Battles from one use of a hero to the next one allowed. */
export const restGap = (tier: HuntTier): number =>
  Math.max(1, tier.exhaustion + EXTRA_REST);

/** Battles (not negotiations) before a position in the tier: the index of the next battle. */
const battlesBefore = (
  tier: HuntTier,
  stage: number,
  encounter: number
): number =>
  tier.stages.flatMap((encounters, index) =>
    encounters.filter(
      (entry) =>
        entry.battle !== null &&
        (index < stage || (index === stage && entry.id < encounter))
    )
  ).length;

/** Index of the first battle after the next healing shrine from a position, if one is left. */
const afterNextShrine = (
  tier: HuntTier,
  { encounter, stage }: HuntProgressLike
): number => {
  for (const [index, encounters] of tier.stages.entries()) {
    const shrine = encounters.find(
      (entry) =>
        entry.battle === null &&
        (index > stage || (index === stage && entry.id >= encounter))
    );
    if (shrine !== undefined) {
      return battlesBefore(tier, index, shrine.id);
    }
  }
  return Number.POSITIVE_INFINITY;
};

/** The hunt running now, if its progress is known. */
export const runningHunt = (
  hunts: readonly StoredHunt[],
  now = Date.now()
): StoredHunt | null =>
  hunts.find((hunt) => hunt.startsAt <= now && now < hunt.endsAt) ?? null;

/** Whether any of the hunt has been played: until then the game reports the first tier. */
export const isStarted = (hunt: HuntProgressLike): boolean =>
  hunt.stage > 0 ||
  hunt.encounter > 0 ||
  Object.keys(hunt.exhausted).length > 0;

/** What is left of the tier and who has to sit out, from the player's progress in it. */
export const startFrom = (
  tier: HuntTier,
  progress: HuntProgressLike
): HuntStart => {
  const from = battlesBefore(tier, progress.stage, progress.encounter);
  const freeFrom = new Map<string, number>();
  // A hero that just fought has the whole exhaustion left, one battle into its rest gap.
  for (const [heroId, left] of Object.entries(progress.exhausted)) {
    freeFrom.set(heroId, from + Math.max(0, left - 1 + EXTRA_REST));
  }
  if (progress.defeated.length > 0) {
    const healed = afterNextShrine(tier, progress);
    for (const heroId of progress.defeated) {
      freeFrom.set(heroId, Math.max(freeFrom.get(heroId) ?? 0, healed));
    }
  }
  return { from, freeFrom };
};

/**
 * The start to plan from: a battle the player picked, or where they are, or the first one. Known
 * rest still counts from a later battle on; from an earlier one the tier is being replayed.
 */
export const startAt = (
  tier: HuntTier,
  progress: HuntProgressLike | null,
  from: number | null
): HuntStart => {
  const current =
    progress !== null && progress.tier === tier.tier
      ? startFrom(tier, progress)
      : WHOLE_TIER;
  if (from === null || from === current.from) {
    return current;
  }
  return { from, freeFrom: from > current.from ? current.freeFrom : new Map() };
};

/** First battle index the hero may fight in. The game names starred-up heroes by their star-up. */
export const heroFreeFrom = (hero: OwnedHero, start: HuntStart): number =>
  Math.max(
    0,
    start.freeFrom.get(hero.id) ?? 0,
    hero.starUpId === null ? 0 : (start.freeFrom.get(hero.starUpId) ?? 0)
  );

/** Colour shares of the enemies, enemy heroes counting for more than their squads. */
const colorShares = (battle: Battle): Record<string, number> => {
  const shares: Record<string, number> = {};
  let total = 0;
  for (const { color, weight } of enemies(battle)) {
    shares[color] = (shares[color] ?? 0) + weight;
    total += weight;
  }
  for (const color of Object.keys(shares)) {
    shares[color] /= total;
  }
  return shares;
};

/**
 * How strong each hero is in each battle, wearing what they wear now: `values[hero][battle]`.
 * Only the colour matchup changes from battle to battle.
 */
export const heroValues = (
  battles: readonly HuntBattle[],
  heroes: readonly OwnedHero[],
  items: readonly OwnedItem[]
): number[][] => {
  const contexts = battles.map(({ battle }) => ({
    battle,
    profile: {
      ...encounterProfile(battle, battle.lanes[0]?.index ?? 0),
      colorShares: colorShares(battle),
    },
    tierMode: stageById(battle.id)?.tierMode ?? FALLBACK_MODE,
  }));
  return heroes.map((hero) => {
    const weights = heroWeights(hero);
    const fit = buildFit(
      buildScore(currentBuild(hero.id, items), weights, "current"),
      weights
    );
    const color = heroById(hero.id)?.color ?? "";
    const rarity = strengthDef(hero)?.rarity ?? 0;
    return contexts.map(({ battle, profile, tierMode }) =>
      gearedStrength(
        heroStrength(hero, {
          boosts: heroBoosts(battle, hero.id, rarity),
          matchup: colorMatchup(profile, color),
          tierMode,
        }),
        fit
      )
    );
  });
};
