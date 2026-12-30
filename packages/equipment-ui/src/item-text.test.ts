import { describe, expect, test } from "bun:test";

import type { OwnedItem, OwnedSub } from "@hoh-tools/equipment/model";

import { isEstimated, levelText, mainText, subText } from "./item-text.ts";

const item = (overrides: Partial<OwnedItem> = {}): OwnedItem => ({
  heroId: null,
  id: "1",
  level: 1,
  main: "AttackBonus",
  rarity: 5,
  set: "Warrior",
  slot: "Ring",
  subs: [],
  ...overrides,
});

const unlocked: OwnedSub = {
  attr: "CritDamage",
  rolled: 0.5,
  unlockAt: 4,
  unlocked: true,
};
const locked: OwnedSub = { ...unlocked, rolled: 0, unlocked: false };

describe("level and main stat", () => {
  test("as is: only what the item has now", () => {
    expect(levelText(item(), "current")).toBe("Lv 1");
    expect(mainText(item(), "current")).toBe("+1%");
  });

  test("levelled: now and at the rarity's max level", () => {
    expect(levelText(item(), "potential")).toBe("Lv 1 → 16");
    expect(mainText(item(), "potential")).toBe("+1% → +9%");
  });

  test("an item at max level reads the same in both modes", () => {
    const maxed = item({ level: 16 });
    for (const mode of ["current", "potential"] as const) {
      expect(levelText(maxed, mode)).toBe("Lv 16");
      expect(mainText(maxed, mode)).toBe("+9%");
    }
  });

  test("an unknown rarity keeps its level", () => {
    expect(levelText(item({ rarity: 99 }), "potential")).toBe("Lv 1");
    expect(mainText(item({ rarity: 99 }), "potential")).toBe("+0%");
  });
});

describe("sub stats", () => {
  test("an unlocked sub keeps its real roll in both modes", () => {
    for (const mode of ["current", "potential"] as const) {
      expect(subText(unlocked, mode)).toBe("+5%");
      expect(isEstimated(unlocked, mode)).toBe(false);
    }
  });

  test("a locked sub has no value as is, and an estimate when levelled", () => {
    expect(subText(locked, "current")).toBeNull();
    expect(isEstimated(locked, "current")).toBe(false);
    expect(subText(locked, "potential")).toBe("est. +5.6%");
    expect(isEstimated(locked, "potential")).toBe(true);
  });
});
