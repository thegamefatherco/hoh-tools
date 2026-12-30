import { describe, expect, test } from "bun:test";

import { maxLevel } from "@hoh-tools/equipment/data";
import type { OwnedItem } from "@hoh-tools/equipment/model";
import type { ItemReview } from "@hoh-tools/equipment/review";

import {
  fitAtMax,
  gainAtMax,
  hasAll,
  hasAny,
  ITEM_VALUES,
  itemSearchText,
  levelsToMax,
  matchesText,
} from "./item-rows.ts";

const review = (
  item: Partial<OwnedItem> = {},
  patch: Partial<ItemReview> = {}
): ItemReview => ({
  bestHeroId: null,
  bestHeroPlan: null,
  betterOwned: 0,
  fit: 0,
  item: {
    heroId: null,
    id: "1",
    level: 1,
    main: "Attack",
    rarity: 3,
    set: "Maori",
    slot: "Hat",
    subs: [
      { attr: "CritChance", rolled: 0.5, unlockAt: 1, unlocked: true },
      { attr: "Defense", rolled: 0, unlockAt: 4, unlocked: false },
    ],
    ...item,
  },
  reasons: [],
  sellEmbers: 0,
  thumbsUp: false,
  value: 0,
  verdict: "sell",
  worthLevelling: [],
  ...patch,
});

const rowOf = (value: unknown): { getValue: () => unknown } => ({
  getValue: () => value,
});

describe("ITEM_VALUES", () => {
  test("worn or free, level range, locked and fit", () => {
    expect(ITEM_VALUES.owner(review())).toBe("free");
    expect(ITEM_VALUES.owner(review({ heroId: "WilliamTell" }))).toBe("worn");
    expect(ITEM_VALUES.levelRange(review())).toBe("first");
    expect(ITEM_VALUES.levelRange(review({ level: 2 }))).toBe("levelled");
    expect(ITEM_VALUES.locked(review())).toBe("no");
    expect(
      ITEM_VALUES.locked(review({}, { reasons: ["build", "locked"] }))
    ).toBe("yes");
    expect(ITEM_VALUES.goodFit(review({}, { thumbsUp: true }))).toBe("yes");
  });

  test("sub stats count while they are still locked", () => {
    expect(ITEM_VALUES.subs(review())).toEqual(["CritChance", "Defense"]);
  });
});

describe("filters on several values", () => {
  const subs = rowOf(ITEM_VALUES.subs(review()));

  test("hasAll needs every chosen value", () => {
    expect(hasAll(subs, "subs", ["CritChance"])).toBe(true);
    expect(hasAll(subs, "subs", ["CritChance", "Defense"])).toBe(true);
    expect(hasAll(subs, "subs", ["CritChance", "Attack"])).toBe(false);
  });

  test("hasAny needs one", () => {
    expect(hasAny(subs, "subs", ["CritChance", "Attack"])).toBe(true);
    expect(hasAny(subs, "subs", ["Attack"])).toBe(false);
  });
});

const finds = (query: string, entry = review()): boolean =>
  matchesText(rowOf(itemSearchText(entry)), "search", query);

describe("itemSearchText", () => {
  test("finds an item by its stats, rarity and heroes, in any order", () => {
    expect(finds("crit rare")).toBe(true);
    expect(finds("legendary")).toBe(false);
    expect(finds("tell", review({ heroId: "WilliamTell" }))).toBe(true);
    expect(finds("tell", review({}, { bestHeroId: "WilliamTell" }))).toBe(true);
    expect(finds("tell")).toBe(false);
  });
});

describe("levelling values", () => {
  const entry = review(
    {},
    {
      worthLevelling: [
        {
          currentFit: 0.25,
          heroId: "WilliamTell",
          plan: "inUse",
          potentialFit: 0.75,
        },
        {
          currentFit: 0,
          heroId: "JaneAusten",
          plan: "later",
          potentialFit: 0.9,
        },
      ],
    }
  );

  test("come from the first hero, in percent", () => {
    expect(fitAtMax(entry)).toBe(75);
    expect(gainAtMax(entry)).toBe(50);
    expect(fitAtMax(review())).toBe(0);
    expect(gainAtMax(review())).toBe(0);
  });

  test("levels to max never go below zero", () => {
    expect(levelsToMax(entry)).toBe(maxLevel(3) - 1);
    expect(levelsToMax(review({ level: 99 }))).toBe(0);
  });
});
