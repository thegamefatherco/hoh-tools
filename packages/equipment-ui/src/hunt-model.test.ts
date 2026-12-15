import { describe, expect, test } from "bun:test";

import { HUNT_TIERS, huntTier } from "@hoh-tools/battles/data";
import type { HuntTier } from "@hoh-tools/battles/data";

import { FIXTURE_HEROES } from "../../equipment/tests/fixture.ts";
import {
  heroFreeFrom,
  huntBattles,
  isStarted,
  restGap,
  runningHunt,
  startAt,
  startFrom,
} from "./hunt-model.ts";
import type { StoredHunt } from "./hunt-model.ts";

const requireTier = (tier: number): HuntTier => {
  const found = huntTier(tier);
  if (found === undefined) {
    throw new Error(`Missing tier ${tier}`);
  }
  return found;
};

const VETERAN_2 = requireTier(5);

const hunt = (changes: Partial<StoredHunt> = {}): StoredHunt => ({
  defeated: [],
  encounter: 0,
  endsAt: 200,
  eventId: "1",
  exhausted: {},
  readAt: 100,
  stage: 0,
  startsAt: 100,
  tier: 5,
  ...changes,
});

describe("huntBattles", () => {
  test("numbers the battles like the game and leaves negotiations out", () => {
    const battles = huntBattles(VETERAN_2);
    expect(battles).toHaveLength(80);
    expect(battles.slice(0, 6).map((battle) => battle.encounter)).toEqual([
      1, 2, 3, 4, 5, 7,
    ]);
    expect(battles[20]).toMatchObject({ encounter: 2, index: 20, stage: 1 });
  });

  test("the section's last battle has enemy heroes and demands more", () => {
    const battles = huntBattles(VETERAN_2);
    expect(battles[3]?.enemyHeroes).toEqual([]);
    expect(battles[4]?.enemyHeroes).toHaveLength(3);
    expect(battles[4]?.demand).toBeGreaterThan(battles[3]?.demand ?? 0);
  });

  test("demand averages 1 in every tier", () => {
    for (const tier of HUNT_TIERS) {
      let total = 0;
      for (const battle of huntBattles(tier)) {
        total += battle.demand;
      }
      expect(total / 80).toBeCloseTo(1);
    }
  });
});

describe("rest", () => {
  test("Exhaustion 5: used in battle 1, free again in battle 6", () => {
    expect(restGap(requireTier(8))).toBe(5);
  });

  test("picks up in the middle of a tier", () => {
    // Stage 1, at encounter 8 (id 7): six battles and a shrine are behind.
    const start = startFrom(
      VETERAN_2,
      hunt({ encounter: 7, exhausted: { A: 3, B: 2, C: 1 } })
    );
    expect(start.from).toBe(6);
    expect(Object.fromEntries(start.freeFrom)).toEqual({ A: 8, B: 7, C: 6 });
  });

  test("defeated heroes are out until after the next shrine", () => {
    // The next shrine is encounter 12 (id 11), after ten battles.
    const start = startFrom(VETERAN_2, hunt({ defeated: ["A"], encounter: 7 }));
    expect(start.freeFrom.get("A")).toBe(10);
  });

  test("a cleared tier has nothing left", () => {
    expect(startFrom(VETERAN_2, hunt({ stage: 4 })).from).toBe(80);
  });

  test("finds starred-up heroes by their star-up", () => {
    const [hero] = FIXTURE_HEROES;
    if (hero === undefined) {
      throw new Error("The fixture has no heroes");
    }
    const start = { from: 0, freeFrom: new Map([["StarUp", 4]]) };
    expect(heroFreeFrom({ ...hero, starUpId: "StarUp" }, start)).toBe(4);
    expect(heroFreeFrom({ ...hero, starUpId: null }, start)).toBe(0);
  });
});

describe("startAt", () => {
  const progress = hunt({ encounter: 7, exhausted: { A: 3 } });

  test("follows the progress unless told otherwise", () => {
    expect(startAt(VETERAN_2, progress, null).from).toBe(6);
    expect(startAt(VETERAN_2, null, null).from).toBe(0);
    expect(startAt(requireTier(6), progress, null).from).toBe(0);
  });

  test("keeps the rest left only when starting later", () => {
    expect(startAt(VETERAN_2, progress, 7).freeFrom.get("A")).toBe(8);
    expect(startAt(VETERAN_2, progress, 0).freeFrom.size).toBe(0);
  });
});

describe("runningHunt", () => {
  test("takes the hunt going on now", () => {
    const past = hunt({ endsAt: 100, startsAt: 0 });
    const current = hunt({ eventId: "2" });
    expect(runningHunt([past, current], 150)?.eventId).toBe("2");
    expect(runningHunt([past], 150)).toBeNull();
    expect(runningHunt([current], 200)).toBeNull();
  });

  test("an untouched hunt is not started", () => {
    expect(isStarted(hunt())).toBe(false);
    expect(isStarted(hunt({ encounter: 1 }))).toBe(true);
  });
});
