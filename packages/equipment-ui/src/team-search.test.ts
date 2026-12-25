import { describe, expect, test } from "bun:test";

import { heroBoosts, stageById, stageBattle } from "@hoh-tools/battles/data";
import type { Battle } from "@hoh-tools/battles/data";
import { heroById } from "@hoh-tools/equipment/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import {
  gearedStrength,
  heroStrength,
  strengthDef,
} from "@hoh-tools/equipment/strength";

import {
  FIXTURE_HEROES,
  FIXTURE_ITEMS,
} from "../../equipment/tests/fixture.ts";
import {
  EMPTY_SETUP,
  allowedIn,
  allowedInBattle,
  pickableHeroes,
  planTeam,
  tunedMembers,
} from "./team-model.ts";
import type { SlotPick, TeamSetup } from "./team-model.ts";
import {
  ROLES,
  SEARCH_BUDGET_MS,
  SEARCH_NODE_BUDGET,
  TOP_TEAMS,
  runTeamSearch,
  searchTeams,
} from "./team-search.ts";
import type { FoundTeam, SearchResult } from "./team-search.ts";

const DIGITS = 6;
const NO_BUDGET = Number.POSITIVE_INFINITY;

const HEROES = pickableHeroes(FIXTURE_HEROES);

const requireBattle = (stageId: string): Battle => {
  const stage = stageById(stageId);
  const battle = stage === undefined ? undefined : stageBattle(stage, "Normal");
  if (battle === undefined) {
    throw new Error(`Missing stage ${stageId}`);
  }
  return battle;
};

const setupFor = (
  stageId: string,
  changes: Partial<TeamSetup> = {}
): TeamSetup => ({ ...EMPTY_SETUP, stageId, ...changes });

const find = (
  battle: Battle,
  setup: TeamSetup,
  heroes: readonly OwnedHero[],
  items: readonly OwnedItem[] = FIXTURE_ITEMS
): Promise<SearchResult> =>
  runTeamSearch(searchTeams(battle, setup, heroes, items), {
    budgetMs: NO_BUDGET,
  });

const classOf = (heroId: string): string => heroById(heroId)?.class ?? "";

const coversRoles = (heroIds: readonly string[]): boolean =>
  ROLES.every((role) =>
    heroIds.some((heroId) => role.classes.includes(classOf(heroId)))
  );

/** The score of a placed team, worked out from the plan the page shows for it. */
const scoreOf = (
  battle: Battle,
  setup: TeamSetup,
  slots: Record<string, SlotPick>,
  heroes: readonly OwnedHero[],
  items: readonly OwnedItem[]
): number => {
  const placed = { ...setup, slots };
  const members = tunedMembers(battle, placed, heroes);
  const plan = planTeam(members, items, placed, SEARCH_NODE_BUDGET);
  let score = 0;
  for (const [index, entry] of members.entries()) {
    const strength = heroStrength(entry.hero, {
      boosts: heroBoosts(
        battle,
        entry.hero.id,
        strengthDef(entry.hero)?.rarity ?? 0
      ),
      matchup: entry.matchup,
      tierMode: stageById(setup.stageId ?? "")?.tierMode ?? "",
    });
    score += gearedStrength(strength, plan.members[index]?.build.fit ?? 0);
  }
  return score;
};

/** The best scores by trying every legal way to fill every slot. */
const bruteForce = (
  battle: Battle,
  setup: TeamSetup,
  heroes: readonly OwnedHero[],
  items: readonly OwnedItem[]
): number[] => {
  const slots = battle.lanes.flatMap((lane) =>
    lane.slots.map((slot) => ({ lane: lane.index, slot }))
  );
  const scores = new Map<string, number>();
  const visit = (index: number, team: string[]): void => {
    const entry = slots[index];
    if (entry === undefined) {
      if (setup.balanced && !coversRoles(team)) {
        return;
      }
      // The same heroes in the same lanes are one team.
      const key = battle.lanes
        .map((lane) =>
          team
            .filter((_, at) => slots[at]?.lane === lane.index)
            .toSorted()
            .join(",")
        )
        .join("|");
      if (!scores.has(key)) {
        const picks = Object.fromEntries(
          team.map((heroId, at) => [
            String(slots[at]?.slot.id),
            { heroId, priority: 1 },
          ])
        );
        scores.set(key, scoreOf(battle, setup, picks, heroes, items));
      }
      return;
    }
    for (const hero of heroes) {
      if (!team.includes(hero.id) && allowedIn(hero.id, battle, entry.slot)) {
        visit(index + 1, [...team, hero.id]);
      }
    }
  };
  visit(0, []);
  return [...scores.values()]
    .toSorted((left, right) => right - left)
    .slice(0, TOP_TEAMS);
};

const expectLegal = (battle: Battle, team: FoundTeam | undefined): void => {
  const ids = team?.heroes.map((entry) => entry.hero.id) ?? [];
  expect(new Set(ids).size).toBe(ids.length);
  const slots = battle.lanes.flatMap((lane) => lane.slots);
  for (const entry of team?.heroes ?? []) {
    const slot = slots.find((candidate) => candidate.id === entry.slotId);
    expect(slot !== undefined && allowedIn(entry.hero.id, battle, slot)).toBe(
      true
    );
  }
};

/** Similar heroes, so that gear and not only strength decides: the hard case for the search. */
const even = (heroes: readonly OwnedHero[]): OwnedHero[] =>
  heroes.map((hero) => ({ ...hero, ascension: 5, awakening: 0, level: 50 }));

const ofClasses = (classes: readonly string[], count: number): OwnedHero[] =>
  classes.flatMap((classId) =>
    HEROES.filter((hero) => classOf(hero.id) === classId).slice(0, count)
  );

describe("searchTeams finds what trying every team finds", () => {
  const roster = even(
    ofClasses(["Defender", "Healer", "SingleStriker", "AreaAttacker"], 2)
  );
  // Fewer items, so the heroes compete for them.
  const scarce = FIXTURE_ITEMS.filter((_, index) => index % 3 === 0);

  for (const balanced of [true, false]) {
    for (const allowTaking of [true, false]) {
      test(`one lane, balanced ${balanced}, taking ${allowTaking}`, async () => {
        const battle = requireBattle("VolcanicJungle_1_1");
        const setup = setupFor("VolcanicJungle_1_1", { allowTaking, balanced });
        const result = await find(battle, setup, roster, scarce);
        const expected = bruteForce(battle, setup, roster, scarce);
        expect(expected.length).toBeGreaterThan(0);
        expect(result.exact).toBe(true);
        expect(result.teams).toHaveLength(expected.length);
        for (const [index, team] of result.teams.entries()) {
          expect(team.score).toBeCloseTo(expected[index] ?? 0, DIGITS);
        }
      });
    }
  }

  test("two lanes", async () => {
    const battle = requireBattle("SiegeOfOrleans_1");
    // Only Area Attackers and Manipulators may enter, so no team is balanced.
    const setup = setupFor("SiegeOfOrleans_1", { balanced: false });
    const legal = even(
      HEROES.filter((hero) => allowedInBattle(hero.id, battle))
    ).slice(0, 7);
    const result = await find(battle, setup, legal);
    const expected = bruteForce(battle, setup, legal, FIXTURE_ITEMS);
    expect(expected.length).toBeGreaterThan(0);
    expect(result.teams).toHaveLength(expected.length);
    for (const [index, team] of result.teams.entries()) {
      expect(team.score).toBeCloseTo(expected[index] ?? 0, DIGITS);
    }
  }, 60_000);
});

describe("searchTeams", () => {
  test("a team's score is that of the plan shown once it is placed", async () => {
    const battle = requireBattle("VolcanicJungle_5_7");
    const setup = setupFor("VolcanicJungle_5_7");
    const { teams } = await find(battle, setup, HEROES);
    expect(teams).toHaveLength(TOP_TEAMS);
    for (const team of teams) {
      expectLegal(battle, team);
      expect(
        scoreOf(battle, setup, team.slots, HEROES, FIXTURE_ITEMS)
      ).toBeCloseTo(team.score, DIGITS);
    }
  });

  test("scores follow the stat priorities, like the plan shown", async () => {
    const battle = requireBattle("VolcanicJungle_5_7");
    const plain = setupFor("VolcanicJungle_5_7");
    const setup = {
      ...plain,
      statPriorities: Object.fromEntries(
        HEROES.map((hero) => [
          hero.id,
          { Attack: "top", InitialFocusInSecondsBonus: "ignore" } as const,
        ])
      ),
    };
    const { teams } = await find(battle, setup, HEROES);
    expect(teams.length).toBeGreaterThan(0);
    for (const team of teams) {
      const { score, slots } = team;
      expect(score).toBeCloseTo(
        scoreOf(battle, setup, slots, HEROES, FIXTURE_ITEMS),
        DIGITS
      );
    }
    const [best] = teams;
    expect(best?.score).not.toBeCloseTo(
      scoreOf(battle, plain, best?.slots ?? {}, HEROES, FIXTURE_ITEMS),
      DIGITS
    );
  }, 60_000);

  test("levelled heroes come before fresh ones that suit the gear better", async () => {
    const battle = requireBattle("VolcanicJungle_5_7");
    const { teams } = await find(
      battle,
      setupFor("VolcanicJungle_5_7"),
      HEROES
    );
    for (const entry of teams[0]?.heroes ?? []) {
      expect(entry.hero.level).toBeGreaterThanOrEqual(40);
    }
  });

  test("Tesla Storm: only heroes of the battle's colour", async () => {
    const battle = requireBattle("TeslaStormBlue_1");
    const { teams } = await find(battle, setupFor("TeslaStormBlue_1"), HEROES);
    expect(teams.length).toBeGreaterThan(0);
    for (const team of teams) {
      expectLegal(battle, team);
      for (const entry of team.heroes) {
        expect(heroById(entry.hero.id)?.color).toBe("blue");
      }
    }
  });

  test("class slots, and roles no slot can hold", async () => {
    const battle = requireBattle("FallOfTroy_3");
    const result = await find(battle, setupFor("FallOfTroy_3"), HEROES);
    expect(result.missingRoles).toEqual(["Defender"]);
    expect(result.teams.length).toBeGreaterThan(0);
    for (const team of result.teams) {
      expect(team.heroes).toHaveLength(6);
      expectLegal(battle, team);
    }
  });

  test("keeps the placed heroes, their slots and their priority", async () => {
    const battle = requireBattle("VolcanicJungle_5_7");
    const [weakest] = HEROES.toSorted(
      (left, right) => left.level - right.level
    );
    const pick = { heroId: weakest?.id ?? "", priority: 2 };
    const slots = { 3: pick };
    const kept = await find(
      battle,
      setupFor("VolcanicJungle_5_7", { keepPlaced: true, slots }),
      HEROES
    );
    expect(kept.teams.length).toBeGreaterThan(0);
    for (const team of kept.teams) {
      expect(team.slots["3"]).toEqual(pick);
      expectLegal(battle, team);
    }
    const scratch = await find(
      battle,
      setupFor("VolcanicJungle_5_7", { slots }),
      HEROES
    );
    expect(
      scratch.teams[0]?.heroes.map((entry) => entry.hero.id)
    ).not.toContain(pick.heroId);
  });

  test("leaves slots empty when there are too few heroes", async () => {
    const battle = requireBattle("VolcanicJungle_5_7");
    const setup = setupFor("VolcanicJungle_5_7");
    const three = await find(battle, setup, HEROES.slice(0, 3));
    expect(three.teams.map((team) => team.heroes.length)).toEqual([3]);
    const none = await find(battle, setup, []);
    expect(none.teams).toEqual([]);
    expect(none.exact).toBe(true);
  });

  test("fills every slot when there are enough heroes, even with few items", async () => {
    const battle = requireBattle("SiegeOfOrleans_1");
    const slotCount = battle.lanes.flatMap((lane) => lane.slots).length;
    const few = FIXTURE_ITEMS.filter((_, index) => index % 8 === 0);
    const result = await runTeamSearch(
      searchTeams(battle, setupFor("SiegeOfOrleans_1"), HEROES, few)
    );
    expect(result.teams.length).toBeGreaterThan(0);
    for (const team of result.teams) {
      expect(team.heroes.length).toBe(slotCount);
    }
  });
});

describe("runTeamSearch", () => {
  const search = () =>
    searchTeams(
      requireBattle("VolcanicJungle_5_7"),
      setupFor("VolcanicJungle_5_7"),
      HEROES,
      FIXTURE_ITEMS
    );

  test("out of budget: the best teams so far, not proven", async () => {
    let clock = 0;
    const result = await runTeamSearch(search(), {
      // Every step takes 1 ms: enough to score each hero and gear a team or two.
      budgetMs: HEROES.length + 2,
      now: () => {
        clock += 1;
        return clock;
      },
    });
    expect(result.exact).toBe(false);
    expect(result.teams.length).toBeGreaterThan(0);
  });

  test("stays within its budget when heroes fight over few items", async () => {
    const few = FIXTURE_ITEMS.filter((_, index) => index % 8 === 0);
    const started = performance.now();
    const result = await runTeamSearch(
      searchTeams(
        requireBattle("SiegeOfOrleans_1"),
        setupFor("SiegeOfOrleans_1"),
        even(HEROES),
        few
      )
    );
    expect(result.teams.length).toBeGreaterThan(0);
    expect(performance.now() - started).toBeLessThan(2 * SEARCH_BUDGET_MS);
  });

  test("stops when asked", async () => {
    const controller = new AbortController();
    controller.abort();
    const result = await runTeamSearch(search(), { signal: controller.signal });
    expect(result).toEqual({
      evaluated: 0,
      exact: false,
      missingRoles: [],
      teams: [],
    });
  });

  test("quick on a real account", async () => {
    const started = performance.now();
    const result = await runTeamSearch(search());
    expect(result.exact).toBe(true);
    expect(performance.now() - started).toBeLessThan(1500);
  });
});
