import { describe, expect, test } from "bun:test";

import { ATTRIBUTES, attributeById, maxLevel } from "../src/data.ts";
import { FIXED_POINT_ONE, fixed, itemFromDto } from "../src/model.ts";
import type { OwnedItem } from "../src/model.ts";
import {
  activeSets,
  buildStats,
  itemContributions,
  mainValue,
  subValue,
} from "../src/stats.ts";
import { FIXTURE } from "./fixture.ts";

/** Game values are rounded to the 16.16 grid; allow two steps of it. */
const RAW_TOLERANCE = 2 / FIXED_POINT_ONE;
/** One average roll as a fraction of the roll maximum, the same for every attribute. */
const AVERAGE_ROLL = 0.55578643;
const RATIO_DIGITS = 6;

const item = (overrides: Partial<OwnedItem> = {}): OwnedItem => ({
  heroId: null,
  id: "1",
  level: 4,
  main: "Attack",
  rarity: 3,
  set: "Warrior",
  slot: "Hand",
  subs: [
    { attr: "CritDamage", rolled: 0.5, unlockAt: 4, unlocked: true },
    { attr: "AttackBonus", rolled: 0, unlockAt: 8, unlocked: false },
  ],
  ...overrides,
});

describe("fixed point", () => {
  test("raw / 65536 for strings, bigints and numbers", () => {
    expect(fixed("65536")).toBe(1);
    expect(fixed(983_040n)).toBe(15);
    expect(fixed(-4915)).toBeCloseTo(-0.075, 4);
    expect(fixed()).toBe(0);
  });
});

describe("values against the game's own boosts", () => {
  test("main value = progression[level - 1] for every fixture item", () => {
    let checked = 0;
    for (const dto of FIXTURE.equipments) {
      const raw = dto.main_attribute?.stat_boost?.value?.raw_value;
      if (raw !== undefined) {
        expect(
          Math.abs(mainValue(itemFromDto(dto), "current") - fixed(raw))
        ).toBeLessThanOrEqual(RAW_TOLERANCE);
        checked += 1;
      }
    }
    expect(checked).toBe(FIXTURE.equipments.length);
  });

  test("sub value = rolled × max for every unlocked fixture sub", () => {
    let checked = 0;
    for (const dto of FIXTURE.equipments) {
      const owned = itemFromDto(dto);
      for (const [index, sub] of (dto.sub_attributes ?? []).entries()) {
        const raw = sub.stat_boost?.value?.raw_value;
        const ownedSub = owned.subs[index];
        if (raw !== undefined && ownedSub !== undefined) {
          expect(
            Math.abs(subValue(ownedSub, "current") - fixed(raw))
          ).toBeLessThanOrEqual(RAW_TOLERANCE);
          checked += 1;
        }
      }
    }
    expect(checked).toBe(546);
  });

  test("an attribute's potential is one average roll of its maximum", () => {
    const rated = ATTRIBUTES.filter(
      (attribute) => attribute.potential !== undefined
    );
    expect(rated.length).toBe(11);
    for (const attribute of rated) {
      expect((attribute.potential ?? 0) / (attribute.subMax ?? 1)).toBeCloseTo(
        AVERAGE_ROLL,
        RATIO_DIGITS
      );
    }
  });
});

describe("modes", () => {
  test("current mode leaves locked subs out", () => {
    const contributions = itemContributions(item(), "current");
    expect(contributions.map((part) => part.attr)).toEqual([
      "Attack",
      "CritDamage",
    ]);
    expect(contributions[0]?.value).toBe(10);
    expect(contributions[1]?.value).toBeCloseTo(0.05, 10);
  });

  test("potential mode: main at max level, locked subs at one average roll", () => {
    const contributions = itemContributions(item(), "potential");
    expect(maxLevel(3)).toBe(8);
    expect(contributions.map((part) => [part.attr, part.calc])).toEqual([
      ["Attack", "add"],
      ["CritDamage", "add"],
      ["AttackBonus", "mul"],
    ]);
    expect(contributions[0]?.value).toBe(19);
    expect(contributions[1]?.value).toBeCloseTo(0.05, 10);
    expect(contributions[2]?.value).toBe(
      attributeById("AttackBonus")?.potential ?? Number.NaN
    );
  });
});

describe("set bonuses", () => {
  const hand = item({ set: "Hunter", slot: "Hand", subs: [] });
  const garment = item({
    main: "Defense",
    set: "Hunter",
    slot: "Garment",
    subs: [],
  });

  test("a set counts only when its whole group is the set", () => {
    expect(activeSets([hand, garment])).toEqual(["Hunter"]);
    expect(activeSets([hand])).toEqual([]);
    expect(activeSets([hand, { ...garment, set: "Warrior" }])).toEqual([]);
  });

  test("build stats sum items and set bonuses per stat and calc", () => {
    const totals = buildStats([hand, garment], "current");
    expect(totals).toEqual([
      { calc: "add", stat: "Attack", value: 10 + 15 },
      { calc: "add", stat: "Defense", value: 10 },
    ]);
  });
});
