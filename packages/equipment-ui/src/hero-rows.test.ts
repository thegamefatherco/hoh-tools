import { describe, expect, test } from "bun:test";

import { reviewInventory } from "@hoh-tools/equipment/review";

import {
  FIXTURE_HEROES,
  FIXTURE_ITEMS,
} from "../../equipment/tests/fixture.ts";
import { HERO_VALUES, heroFit, heroGain, heroRows } from "./hero-rows.ts";

const REVIEW = reviewInventory(FIXTURE_ITEMS, FIXTURE_HEROES);
const ROWS = heroRows({
  builds: REVIEW.builds,
  heroes: FIXTURE_HEROES,
  items: FIXTURE_ITEMS,
  mode: "current",
  plans: REVIEW.plans,
});

const isDescending = (values: readonly number[]): boolean =>
  values.every((value, index) => index === 0 || value <= values[index - 1]);

describe("heroRows", () => {
  test("heroes wearing gear come first, most to gain first", () => {
    expect(ROWS).toHaveLength(FIXTURE_HEROES.length);
    const rated = ROWS.filter((row) => row.rated);
    expect(ROWS.slice(0, rated.length)).toEqual(rated);
    const worn = rated.filter((row) => HERO_VALUES.gear(row) === "worn");
    const bare = rated.slice(worn.length);
    expect(worn.length).toBeGreaterThan(0);
    expect(bare.every((row) => HERO_VALUES.gear(row) === "none")).toBe(true);
    for (const group of [worn, bare]) {
      expect(isDescending(group.map(heroGain))).toBe(true);
    }
  });

  test("a hero with nothing on has no fit to filter by", () => {
    for (const row of ROWS) {
      expect(heroFit(row) > 0).toBe(row.rated && row.currentFit > 0);
      expect(HERO_VALUES.upgrade(row)).toBe(heroGain(row) > 0 ? "yes" : "no");
    }
  });
});
