import { describe, expect, test } from "bun:test";

import { currentBuild, recommendBuilds } from "../src/builds.ts";
import { SLOT_IDS, heroById, heroWeights } from "../src/data.ts";
import { reviewInventory } from "../src/review.ts";
import { FIXTURE, FIXTURE_HEROES, FIXTURE_ITEMS } from "./fixture.ts";

const EPSILON = 1e-9;

describe("startup fixture", () => {
  test("counts", () => {
    expect(FIXTURE_ITEMS).toHaveLength(534);
    expect(FIXTURE_HEROES).toHaveLength(80);
    expect(FIXTURE_ITEMS.filter((item) => item.heroId !== null)).toHaveLength(
      160
    );
    expect(new Set(FIXTURE_ITEMS.map((item) => item.id)).size).toBe(534);
  });

  test("converters keep ids and strip prefixes", () => {
    const [dto] = FIXTURE.equipments;
    const [item] = FIXTURE_ITEMS;
    expect(item?.id).toBe(String(dto?.id));
    expect(item?.slot).toBe("Ring");
    expect(item?.set).toBe("Maori");
    expect(item?.rarity).toBe(3);
    expect(item?.main).toBe("Attack");
    expect(FIXTURE_HEROES[0]).toEqual({
      ascension: 6,
      awakening: 0,
      id: "Menes",
      level: 62,
      starUpId: null,
    });
  });

  test("every equipped hero wears exactly one item per slot", () => {
    const wearers = new Set(
      FIXTURE_ITEMS.flatMap((item) =>
        item.heroId === null ? [] : [item.heroId]
      )
    );
    expect(wearers.size).toBe(32);
    const unlocked = new Set(FIXTURE_HEROES.map((hero) => hero.id));
    for (const heroId of wearers) {
      expect(unlocked.has(heroId)).toBe(true);
      const worn = currentBuild(heroId, FIXTURE_ITEMS);
      expect(worn.map((item) => item.slot)).toEqual([...SLOT_IDS]);
      expect(worn.every((item) => item.heroId === heroId)).toBe(true);
    }
  });

  test("every unlocked hero is known and has weights", () => {
    for (const hero of FIXTURE_HEROES) {
      expect(heroById(hero.id)).toBeDefined();
      expect(Object.keys(heroWeights(hero)).length).toBeGreaterThan(0);
    }
  });

  test("builds for every hero: full, best first, never worse than current gear", () => {
    for (const hero of FIXTURE_HEROES) {
      const builds = recommendBuilds(hero, FIXTURE_ITEMS);
      expect(builds).toHaveLength(5);
      for (const [index, build] of builds.entries()) {
        expect(build.items.map((item) => item.slot)).toEqual([...SLOT_IDS]);
        expect(build.fit).toBeGreaterThan(0);
        expect(build.fit).toBeLessThanOrEqual(1);
        if (index > 0) {
          expect(build.score).toBeLessThanOrEqual(
            (builds[index - 1]?.score ?? 0) + EPSILON
          );
        }
      }
      expect(builds[0]?.gain).toBeGreaterThanOrEqual(-EPSILON);
    }
  });

  test("review", () => {
    const review = reviewInventory(FIXTURE_ITEMS, FIXTURE_HEROES);
    expect(review.count).toBe(534);
    expect(review.overCap).toBe(0);
    expect(Object.keys(review.builds)).toHaveLength(80);
    for (const entry of review.items) {
      if (entry.item.heroId !== null) {
        expect(entry.verdict).toBe("keeper");
      }
      expect(entry.fit).toBeGreaterThan(0);
    }
    expect(review.sellCount).toBeGreaterThan(0);
    expect(review.sellCount).toBeLessThan(534 - 160);
  });
});
