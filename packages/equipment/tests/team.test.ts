import { describe, expect, test } from "bun:test";

import {
  kBestGroupCombos,
  recommendBuilds,
  topGroupCombos,
} from "../src/builds.ts";
import { GROUPS, heroWeights } from "../src/data.ts";
import type { Weights } from "../src/data.ts";
import type { OwnedHero, OwnedItem } from "../src/model.ts";
import { bestBuildScore, buildScore, itemScore } from "../src/score.ts";
import { allocateTeam } from "../src/team.ts";
import type { TeamMember } from "../src/team.ts";
import { FIXTURE_HEROES, FIXTURE_ITEMS } from "./fixture.ts";

const DIGITS = 9;
const TIE = 1e-6;
/** Search nodes per group, far below the default: a work limit that no slow machine can break. */
const TEAM_NODE_BUDGET = 50_000;
const SMALL_POOL_PER_SLOT = 3;

const member = (hero: OwnedHero, priority = 1): TeamMember => ({
  hero,
  priority,
  weights: heroWeights(hero),
});

/** Heroes the game has weights for, most items worn first: the ones players actually use. */
const weightedHeroes = FIXTURE_HEROES.filter(
  (hero) => Object.keys(heroWeights(hero)).length > 0
).toSorted(
  (left, right) =>
    FIXTURE_ITEMS.filter((item) => item.heroId === right.id).length -
      FIXTURE_ITEMS.filter((item) => item.heroId === left.id).length ||
    left.id.localeCompare(right.id)
);

const requireHero = (index: number): OwnedHero => {
  const hero = weightedHeroes[index];
  if (hero === undefined) {
    throw new Error(`The fixture has no weighted hero #${index}`);
  }
  return hero;
};

const comboIds = (items: readonly OwnedItem[]): string =>
  items.map((item) => item.id).join("|");

describe("kBestGroupCombos", () => {
  test("ranks like topGroupCombos", () => {
    for (const hero of weightedHeroes.slice(0, 8)) {
      const weights = heroWeights(hero);
      for (const group of GROUPS.keys()) {
        for (const k of [1, 3, 5, 8]) {
          for (const mode of ["current", "potential"] as const) {
            const expected = topGroupCombos(FIXTURE_ITEMS, weights, group, {
              k,
              mode,
            });
            const actual = kBestGroupCombos(FIXTURE_ITEMS, weights, group, {
              k,
              mode,
            });
            expect(actual).toHaveLength(expected.length);
            for (const [index, combo] of actual.entries()) {
              expect(combo.score).toBeCloseTo(
                expected[index]?.score ?? Number.NaN,
                DIGITS
              );
            }
            // Combos tied with the last one may differ by float noise in the order of sums.
            const last = expected.at(-1)?.score ?? 0;
            const clear = (combos: typeof expected): string[] =>
              combos
                .filter((combo) => combo.score > last + TIE)
                .map((combo) => comboIds(combo.items))
                .toSorted();
            expect(clear(actual)).toEqual(clear(expected));
          }
        }
      }
    }
  });
});

const valueOf = (entry: TeamMember, items: readonly OwnedItem[]): number =>
  (entry.priority * buildScore(items, entry.weights, "current")) /
  bestBuildScore(entry.weights);

/** The best plan by trying every pair of disjoint full group combos (or none) per hero. */
const bruteForceValue = (
  members: readonly TeamMember[],
  pool: readonly OwnedItem[]
): number => {
  let total = 0;
  for (const slots of GROUPS.values()) {
    let combos: OwnedItem[][] = [[]];
    for (const slot of slots) {
      const options = pool.filter((item) => item.slot === slot);
      combos = combos.flatMap((combo) =>
        options.map((item) => [...combo, item])
      );
    }
    const choices: (OwnedItem[] | null)[] = [null, ...combos];
    let best = 0;
    const visit = (index: number, used: Set<string>, value: number): void => {
      const entry = members[index];
      if (entry === undefined) {
        best = Math.max(best, value);
        return;
      }
      for (const choice of choices) {
        if (choice === null) {
          visit(index + 1, used, value);
        } else if (choice.every((item) => !used.has(item.id))) {
          const next = new Set(used);
          for (const item of choice) {
            next.add(item.id);
          }
          visit(index + 1, next, value + valueOf(entry, choice));
        }
      }
    };
    visit(0, new Set(), 0);
    total += best;
  }
  return total;
};

/** A few items per slot that the given heroes all want: a pool they must fight over. */
const contestedPool = (weights: readonly Weights[]): OwnedItem[] => {
  const pool: OwnedItem[] = [];
  for (const slots of GROUPS.values()) {
    for (const slot of slots) {
      const inSlot = FIXTURE_ITEMS.filter((item) => item.slot === slot);
      const ranked = inSlot.toSorted((left, right) => {
        let leftScore = 0;
        let rightScore = 0;
        for (const entry of weights) {
          leftScore += itemScore(left, entry, "current");
          rightScore += itemScore(right, entry, "current");
        }
        return rightScore - leftScore || left.id.localeCompare(right.id);
      });
      pool.push(...ranked.slice(0, SMALL_POOL_PER_SLOT));
    }
  }
  return pool;
};

describe("allocateTeam", () => {
  test("a one-hero team gets the hero's best build", () => {
    for (const index of [0, 1, 2]) {
      const hero = requireHero(index);
      const plan = allocateTeam([member(hero)], FIXTURE_ITEMS);
      const [best] = recommendBuilds(hero, FIXTURE_ITEMS);
      const [only] = plan.members;
      expect(plan.exact).toBe(true);
      expect(only?.build.score).toBeCloseTo(best?.score ?? Number.NaN, DIGITS);
      expect(only?.value).toBeCloseTo(best?.fit ?? Number.NaN, DIGITS);
    }
  });

  test("no item goes to two heroes, and the plan is proven", () => {
    const members = [0, 1, 2, 3, 4].map((index) => member(requireHero(index)));
    const plan = allocateTeam(members, FIXTURE_ITEMS);
    const ids = plan.members.flatMap((entry) =>
      entry.build.items.map((item) => item.id)
    );
    expect(new Set(ids).size).toBe(ids.length);
    expect(plan.exact).toBe(true);
    for (const entry of plan.members) {
      expect(entry.build.items).toHaveLength(5);
    }
    let total = 0;
    for (const entry of plan.members) {
      total += entry.value;
    }
    expect(plan.total).toBeCloseTo(total, DIGITS);
  });

  test("matches brute force on a contested pool, priorities included", () => {
    for (const priorities of [
      [1, 1, 1],
      [2, 1, 0.5],
      [0.5, 1, 2],
    ]) {
      const members = priorities.map((priority, index) =>
        member(requireHero(index), priority)
      );
      const pool = contestedPool(members.map((entry) => entry.weights));
      const plan = allocateTeam(members, pool, { initialK: 2 });
      expect(plan.exact).toBe(true);
      expect(plan.total).toBeCloseTo(bruteForceValue(members, pool), DIGITS);
    }
  });

  test("a higher priority wins the contested items", () => {
    const hero = requireHero(0);
    const twin: OwnedHero = { ...hero, id: `${hero.id}Twin` };
    const pool = contestedPool([heroWeights(hero)]);
    const plan = allocateTeam(
      [member(hero, 1), { ...member(hero, 2), hero: twin }],
      pool
    );
    const [low, high] = plan.members;
    expect(high?.build.score ?? 0).toBeGreaterThanOrEqual(
      low?.build.score ?? 0
    );
  });

  test("without taking, items worn outside the team stay put", () => {
    const members = [0, 1].map((index) => member(requireHero(index)));
    const team = new Set(members.map((entry) => entry.hero.id));
    const plan = allocateTeam(members, FIXTURE_ITEMS, { allowTaking: false });
    for (const entry of plan.members) {
      for (const item of entry.build.items) {
        expect(item.heroId === null || team.has(item.heroId)).toBe(true);
      }
    }
    const taking = allocateTeam(members, FIXTURE_ITEMS);
    expect(taking.total).toBeGreaterThanOrEqual(plan.total - TIE);
  });

  test("six heroes are proven well under the node budget", () => {
    const members = [0, 1, 2, 3, 4, 5].map((index) =>
      member(requireHero(index))
    );
    const plan = allocateTeam(members, FIXTURE_ITEMS, {
      mode: "potential",
      nodeBudget: TEAM_NODE_BUDGET,
    });
    expect(plan.members).toHaveLength(6);
    expect(plan.exact).toBe(true);
  });
});
