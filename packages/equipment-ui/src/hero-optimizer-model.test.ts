import { describe, expect, test } from "bun:test";

import { STAGES, stageBattle } from "@hoh-tools/battles/data";
import { recommendBuilds } from "@hoh-tools/equipment/builds";
import type { OwnedHero } from "@hoh-tools/equipment/model";

import {
  FIXTURE_HEROES,
  FIXTURE_ITEMS,
} from "../../equipment/tests/fixture.ts";
import {
  EMPTY_HERO_SETUP,
  optimizeHero,
  parseHeroSetup,
} from "./hero-optimizer-model.ts";
import type { HeroSetup } from "./hero-optimizer-model.ts";
import { recommendedStats } from "./stat-priorities.ts";
import type { StatLevels } from "./stat-priorities.ts";
import { pickableHeroes } from "./team-model.ts";

const HEROES = pickableHeroes(FIXTURE_HEROES);

const requireHero = (): OwnedHero => {
  const hero = HEROES.find((entry) =>
    FIXTURE_ITEMS.some((item) => item.heroId === entry.id)
  );
  if (hero === undefined) {
    throw new Error("The fixture has no hero wearing gear");
  }
  return hero;
};

const HERO = requireHero();

const optimize = (
  patch: Partial<HeroSetup> = {},
  levels?: StatLevels
): ReturnType<typeof optimizeHero> =>
  optimizeHero(HERO, FIXTURE_ITEMS, {
    levels,
    mode: "current",
    setup: { ...EMPTY_HERO_SETUP, ...patch },
  });

const twoLaneStage = (): string => {
  const stage = STAGES.find(
    (entry) => (stageBattle(entry, "Normal")?.lanes.length ?? 0) > 1
  );
  if (stage === undefined) {
    throw new Error("No battle has two lanes");
  }
  return stage.id;
};

describe("parseHeroSetup", () => {
  test("falls back to defaults for junk", () => {
    expect(parseHeroSetup(null)).toEqual(EMPTY_HERO_SETUP);
    expect(
      parseHeroSetup({
        allowTaking: "no",
        difficulty: 4,
        disabled: ["nope"],
        lane: "left",
        stageId: "NoSuchStage",
      })
    ).toEqual(EMPTY_HERO_SETUP);
  });

  test("round-trips a saved setup", () => {
    const setup: HeroSetup = {
      allowTaking: false,
      difficulty: "Hard",
      disabled: ["waves"],
      lane: 1,
      stageId: "Panganea_7_6",
    };
    expect(parseHeroSetup(structuredClone(setup))).toEqual(setup);
  });
});

describe("optimizeHero", () => {
  test("without a battle or changed stats, gives the game's recommendation", () => {
    const { builds, encounter } = optimize();
    expect(encounter).toBeNull();
    expect(builds.length).toBeGreaterThan(0);
    expect(builds).toEqual(recommendBuilds(HERO, FIXTURE_ITEMS));
  });

  test("free gear only never takes from other heroes, for any hero", () => {
    for (const hero of HEROES) {
      const { builds } = optimizeHero(hero, FIXTURE_ITEMS, {
        mode: "current",
        setup: { ...EMPTY_HERO_SETUP, allowTaking: false },
      });
      for (const { items, taken } of builds) {
        expect(taken).toEqual([]);
        expect(
          items.every(({ heroId }) => heroId === null || heroId === hero.id)
        ).toBe(true);
      }
    }
  });

  test("a battle tunes the weights, unless every factor is off", () => {
    const stageId = "Panganea_7_6";
    const tuned = optimize({ stageId });
    expect(tuned.encounter?.battle.id).toStartWith(stageId);
    expect(tuned.weights).not.toEqual(optimize().weights);
    const off = optimize({
      disabled: ["targets", "color", "waves", "weakness", "objective"],
      stageId,
    });
    expect(off.weights).toEqual(optimize().weights);
  });

  test("uses the picked lane when the battle has it", () => {
    const stageId = twoLaneStage();
    expect(optimize({ lane: 1, stageId }).encounter?.lane).toBe(1);
    expect(optimize({ lane: 0, stageId }).encounter?.lane).toBe(0);
    expect([0, 1]).toContain(
      optimize({ lane: 9, stageId }).encounter?.lane ?? -1
    );
  });

  test("stat levels change what counts; ignoring everything gives no builds", () => {
    const stats = recommendedStats(HERO);
    const [first] = stats;
    const top = optimize({}, { [first.stat]: "top" });
    expect(top.weights[first.stat]).toBe(first.points * 4);
    const ignored = Object.fromEntries(
      stats.map(({ stat }) => [stat, "ignore" as const])
    );
    expect(optimize({}, ignored).builds).toEqual([]);
  });
});
