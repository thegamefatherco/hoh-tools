import { describe, expect, test } from "bun:test";

import { HUNT_TIERS, huntTier } from "@hoh-tools/battles/data";
import type { HuntTier } from "@hoh-tools/battles/data";
import { heroById } from "@hoh-tools/equipment/data";
import type { OwnedHero } from "@hoh-tools/equipment/model";

import {
  FIXTURE_HEROES,
  FIXTURE_ITEMS,
} from "../../equipment/tests/fixture.ts";
import {
  WHOLE_TIER,
  heroFreeFrom,
  heroValues,
  huntBattles,
  restGap,
  startFrom,
} from "./hunt-model.ts";
import type { HuntStart } from "./hunt-model.ts";
import { MISSING_ROLE_FACTOR, searchHunt } from "./hunt-search.ts";
import type {
  HuntPlan,
  HuntSearchInput,
  PlannedBattle,
} from "./hunt-search.ts";
import { pickableHeroes } from "./team-model.ts";
import { ROLES } from "./team-search.ts";

/** Enough to settle, and quick. */
const MOVES = 150_000;
const SLOTS = 5;
const HEROES = pickableHeroes(FIXTURE_HEROES);

const requireTier = (tier: number): HuntTier => {
  const found = huntTier(tier);
  if (found === undefined) {
    throw new Error(`Missing tier ${tier}`);
  }
  return found;
};

const plan = (
  input: Partial<HuntSearchInput> & { tier: HuntTier }
): HuntPlan => {
  const search = searchHunt({
    heroes: HEROES,
    items: FIXTURE_ITEMS,
    moves: MOVES,
    ...input,
  });
  for (;;) {
    const step = search.next();
    if (step.done === true) {
      return step.value;
    }
  }
};

const idsOf = (battle: PlannedBattle): string[] =>
  battle.heroes.map((entry) => entry.hero.id);

/** Every breach of the rest rule, the start or the one-place-per-hero rule. */
const breaches = (
  found: HuntPlan,
  tier: HuntTier,
  start: HuntStart = WHOLE_TIER
): string[] => {
  const problems: string[] = [];
  const last = new Map<string, number>();
  for (const battle of found.battles) {
    if (new Set(idsOf(battle)).size !== battle.heroes.length) {
      problems.push(`twice in battle ${battle.index}`);
    }
    for (const { hero } of battle.heroes) {
      const previous = last.get(hero.id) ?? Number.NEGATIVE_INFINITY;
      if (
        battle.index - previous < restGap(tier) ||
        battle.index < heroFreeFrom(hero, start)
      ) {
        problems.push(`${hero.id} is tired in battle ${battle.index}`);
      }
      last.set(hero.id, battle.index);
    }
  }
  return problems;
};

const isHeroFight = (battle: PlannedBattle): boolean =>
  battle.enemyHeroes.length > 0;

const averageStrength = (battles: readonly PlannedBattle[]): number => {
  let total = 0;
  for (const battle of battles) {
    total += battle.strength;
  }
  return total / battles.length;
};

describe("searchHunt", () => {
  test("every tier: full teams of rested heroes", () => {
    for (const tier of HUNT_TIERS) {
      const found = plan({ moves: 40_000, tier });
      expect(found.battles).toHaveLength(80);
      expect(found.emptySlots).toBe(0);
      expect(breaches(found, tier)).toEqual([]);
    }
  });

  test("hero fights get the stronger teams once heroes have to rest", () => {
    for (const tier of HUNT_TIERS.filter((entry) => entry.exhaustion > 2)) {
      const { battles } = plan({ tier });
      expect(averageStrength(battles.filter(isHeroFight))).toBeGreaterThan(
        averageStrength(battles.filter((battle) => !isHeroFight(battle)))
      );
    }
  });

  test("improves on its first plan, and always finds the same one", () => {
    const tier = requireTier(8);
    const first = plan({ moves: 0, tier });
    const found = plan({ tier });
    expect(found.score).toBeGreaterThan(first.score);
    expect(plan({ tier })).toEqual(found);
  });

  test("starts where the player is and leaves resting heroes out", () => {
    const tier = requireTier(8);
    const strongest = plan({ tier }).battles[0]?.heroes ?? [];
    const start = startFrom(tier, {
      defeated: [strongest[0]?.hero.id ?? ""],
      encounter: 7,
      endsAt: 1,
      eventId: "1",
      exhausted: Object.fromEntries(
        strongest.slice(1).map((entry) => [entry.hero.id, 5])
      ),
      stage: 0,
      startsAt: 0,
      tier: 8,
    });
    const found = plan({ start, tier });
    expect(found.battles).toHaveLength(74);
    expect(found.battles[0]).toMatchObject({ encounter: 8, index: 6 });
    expect(start.freeFrom.size).toBe(SLOTS);
    expect(breaches(found, tier, start)).toEqual([]);
  });

  test("too few heroes: leaves slots empty instead of breaking the rule", () => {
    const tier = requireTier(10);
    const found = plan({ heroes: HEROES.slice(0, 12), tier });
    expect(found.emptySlots).toBeGreaterThan(0);
    expect(breaches(found, tier)).toEqual([]);
    expect(plan({ heroes: [], tier }).emptySlots).toBe(80 * SLOTS);
  });

  test("a cleared tier gives an empty plan", () => {
    const tier = requireTier(5);
    expect(
      plan({ start: { from: 80, freeFrom: new Map() }, tier }).battles
    ).toEqual([]);
  });

  test("can be stopped with a full plan at any time", () => {
    const step = searchHunt({
      heroes: HEROES,
      items: FIXTURE_ITEMS,
      tier: requireTier(5),
    }).next();
    expect(step.done).toBe(false);
    if (step.done !== true) {
      expect(step.value.plan().emptySlots).toBe(0);
    }
  });

  test("finds the best plan of a hunt small enough to try them all", () => {
    const { stages, ...rest } = requireTier(2);
    const tier: HuntTier = { ...rest, stages: [stages[0]?.slice(2, 5) ?? []] };
    expect(tier.exhaustion).toBe(2);
    const heroes = HEROES.slice(20, 31);
    const battles = huntBattles(tier);
    const values = heroValues(battles, heroes, FIXTURE_ITEMS);
    const roles = heroes.map((hero: OwnedHero) =>
      ROLES.findIndex((role) =>
        role.classes.includes(heroById(hero.id)?.class ?? "")
      )
    );
    const scoreOf = (team: readonly number[], at: number): number => {
      let strength = 0;
      for (const hero of team) {
        strength += values[hero]?.[at] ?? 0;
      }
      const missing = ROLES.filter(
        (_, role) => !team.some((hero) => roles[hero] === role)
      ).length;
      return (
        (battles[at]?.demand ?? 0) *
        Math.log(strength * MISSING_ROLE_FACTOR ** missing)
      );
    };
    const teamsOf = (pool: readonly number[], size = SLOTS): number[][] =>
      size === 0
        ? [[]]
        : pool.flatMap((hero, index) =>
            teamsOf(pool.slice(index + 1), size - 1).map((team) => [
              hero,
              ...team,
            ])
          );
    const everyone = [...heroes.keys()];
    const without = (team: readonly number[]): number[] =>
      everyone.filter((hero) => !team.includes(hero));
    // With a gap of 2 only neighbouring battles can't share heroes.
    let best = Number.NEGATIVE_INFINITY;
    for (const middle of teamsOf(everyone)) {
      const others = teamsOf(without(middle));
      const bestAt = (at: number): number =>
        Math.max(...others.map((team) => scoreOf(team, at)));
      best = Math.max(best, bestAt(0) + scoreOf(middle, 1) + bestAt(2));
    }
    expect(plan({ heroes, tier }).score).toBeCloseTo(best, 3);
  });
});
