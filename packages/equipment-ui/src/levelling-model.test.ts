import { describe, expect, test } from "bun:test";

import { reviewInventory } from "@hoh-tools/equipment/review";

import {
  FIXTURE_HEROES,
  FIXTURE_ITEMS,
} from "../../equipment/tests/fixture.ts";
import {
  levellingGain,
  levellingHeroIds,
  levellingItems,
} from "./levelling-model.ts";

const ITEMS = levellingItems(reviewInventory(FIXTURE_ITEMS, FIXTURE_HEROES));

const isSorted = (values: readonly number[]): boolean =>
  values.every((value, index) => index === 0 || value >= values[index - 1]);

describe("levellingItems", () => {
  test("only items worth levelling, for heroes in use first, most to gain first", () => {
    expect(ITEMS.length).toBeGreaterThan(0);
    expect(ITEMS.every(({ worthLevelling }) => worthLevelling.length > 0)).toBe(
      true
    );
    const forLater = ITEMS.filter(
      ({ worthLevelling }) => worthLevelling[0]?.plan === "later"
    );
    const inUse = ITEMS.slice(0, ITEMS.length - forLater.length);
    expect(ITEMS.slice(inUse.length)).toEqual(forLater);
    for (const group of [inUse, forLater]) {
      expect(isSorted(group.map((item) => -levellingGain(item)))).toBe(true);
    }
  });

  test("lists the heroes they are for", () => {
    const ids = levellingHeroIds(ITEMS);
    expect(ids.size).toBeGreaterThan(0);
    expect(
      ITEMS.every(({ worthLevelling }) =>
        worthLevelling.every(({ heroId }) => ids.has(heroId))
      )
    ).toBe(true);
  });
});
