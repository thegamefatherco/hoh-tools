import { describe, expect, test } from "bun:test";

import {
  currentBuild,
  recommendBuilds,
  topGroupCombos,
} from "../src/builds.ts";
import { GROUPS, SLOT_IDS, heroWeights, slotAttributes } from "../src/data.ts";
import type { Weights } from "../src/data.ts";
import type { OwnedHero, OwnedItem, OwnedSub } from "../src/model.ts";
import { buildScore } from "../src/score.ts";

const DIGITS = 9;
const ITEMS_PER_SLOT = 6;
const SEED = 20_261_211;
const PARK_MILLER_MODULUS = 2_147_483_647;
const PARK_MILLER_MULTIPLIER = 48_271;
const ARMAMENT_SETS = ["Hunter", "Warrior", "Knight"];
const ADORNMENT_SETS = ["Jackal", "Magician", "Bedouin"];
const RARITIES = [2, 3, 4, 5];
const LEVELS: Readonly<Record<number, number>> = { 2: 4, 3: 8, 4: 12, 5: 16 };

/** Park-Miller minimal standard generator: deterministic synthetic inventories. */
const generator = (seed: number): (() => number) => {
  let state = seed % PARK_MILLER_MODULUS || 1;
  return () => {
    state = (state * PARK_MILLER_MULTIPLIER) % PARK_MILLER_MODULUS;
    return (state - 1) / (PARK_MILLER_MODULUS - 1);
  };
};

const pick = <T>(random: () => number, list: readonly T[]): T => {
  const value = list[Math.floor(random() * list.length)];
  if (value === undefined) {
    throw new Error("Cannot pick from an empty list");
  }
  return value;
};

const syntheticInventory = (seed: number): OwnedItem[] => {
  const random = generator(seed);
  const items: OwnedItem[] = [];
  for (const slot of SLOT_IDS) {
    const sets = ["Hand", "Garment"].includes(slot)
      ? ARMAMENT_SETS
      : ADORNMENT_SETS;
    const { main, sub } = slotAttributes(slot);
    for (let index = 0; index < ITEMS_PER_SLOT; index += 1) {
      const rarity = pick(random, RARITIES);
      const mainAttr = pick(random, main);
      const subs: OwnedSub[] = sub
        .filter((attr) => attr !== mainAttr)
        .toSorted(() => random() - 0.5)
        .slice(0, rarity - 1)
        .map((attr, subIndex) => ({
          attr,
          rolled: Math.round(random() * 100) / 100,
          unlockAt: (subIndex + 1) * 4,
          unlocked: random() > 0.3,
        }));
      items.push({
        heroId: null,
        id: `${slot}-${index}`,
        level: 1 + Math.floor(random() * (LEVELS[rarity] ?? 1)),
        main: mainAttr,
        rarity,
        set: pick(random, sets),
        slot,
        subs,
      });
    }
  }
  return items;
};

/** Every combination of one item per slot. */
const allCombos = (
  items: readonly OwnedItem[],
  slots: readonly string[]
): OwnedItem[][] => {
  let combos: OwnedItem[][] = [[]];
  for (const slot of slots) {
    const options = items.filter((item) => item.slot === slot);
    combos = combos.flatMap((combo) => options.map((item) => [...combo, item]));
  }
  return combos;
};

const bruteForceTop = (
  items: readonly OwnedItem[],
  slots: readonly string[],
  weights: Weights,
  count: number
): number[] =>
  allCombos(items, slots)
    .map((combo) => buildScore(combo, weights, "current"))
    .toSorted((left, right) => right - left)
    .slice(0, count);

const hero = (id: string): OwnedHero => ({
  ascension: 0,
  awakening: 0,
  id,
  level: 1,
  starUpId: null,
});

describe("build search is exact", () => {
  for (const [offset, heroId] of [
    "HuaMulan",
    "KingMinos",
    "Menes",
    "WuZetian",
  ].entries()) {
    test(`top builds match brute force for ${heroId}`, () => {
      const items = syntheticInventory(SEED + offset);
      const weights = heroWeights(hero(heroId));
      for (const [k, top] of [
        [5, 5],
        [2, 3],
        [1, 1],
      ] as const) {
        const builds = recommendBuilds(hero(heroId), items, { k, top });
        const expected = bruteForceTop(items, SLOT_IDS, weights, top);
        expect(builds.map((build) => build.score)).toHaveLength(
          expected.length
        );
        for (const [index, build] of builds.entries()) {
          expect(build.score).toBeCloseTo(
            expected[index] ?? Number.NaN,
            DIGITS
          );
          expect(build.items.map((item) => item.slot)).toEqual([...SLOT_IDS]);
        }
      }
    });
  }

  test("group combos match brute force per group", () => {
    const items = syntheticInventory(SEED);
    const weights = heroWeights(hero("HuaMulan"));
    for (const [group, slots] of GROUPS) {
      const combos = topGroupCombos(items, weights, group, { k: 4 });
      const expected = bruteForceTop(items, slots, weights, 4);
      expect(combos.map((combo) => combo.score)).toHaveLength(4);
      for (const [index, combo] of combos.entries()) {
        expect(combo.score).toBeCloseTo(expected[index] ?? Number.NaN, DIGITS);
      }
    }
  });
});

describe("custom weights", () => {
  const items = syntheticInventory(SEED);
  const tell = hero("WilliamTell");

  test("the hero's own weights are the default", () => {
    expect(
      recommendBuilds(tell, items, { weights: heroWeights(tell) })
    ).toEqual(recommendBuilds(tell, items));
  });

  test("builds are ranked and scored by the weights given", () => {
    const weights: Weights = { MaxHitPoints: 1 };
    const builds = recommendBuilds(tell, items, { weights });
    expect(builds.length).toBeGreaterThan(0);
    for (const build of builds) {
      expect(build.score).toBeCloseTo(
        buildScore(build.items, weights, "current"),
        DIGITS
      );
    }
  });

  test("no builds when no stat counts", () => {
    expect(
      recommendBuilds(tell, items, { weights: { MaxHitPoints: 0 } })
    ).toEqual([]);
  });
});

describe("set versus no set", () => {
  const base = { heroId: null, level: 4, rarity: 2, subs: [] };
  // Hunter's bonus is +15 Attack; the off-set Rare level 8 pieces carry 19 against 9.
  const items: OwnedItem[] = [
    { ...base, id: "hunter-hand", main: "Attack", set: "Hunter", slot: "Hand" },
    {
      ...base,
      id: "hunter-garment",
      main: "Defense",
      set: "Hunter",
      slot: "Garment",
    },
    {
      ...base,
      id: "other-hand",
      level: 8,
      main: "Attack",
      rarity: 3,
      set: "Warrior",
      slot: "Hand",
    },
    {
      ...base,
      id: "other-garment",
      level: 8,
      main: "Defense",
      rarity: 3,
      set: "Knight",
      slot: "Garment",
    },
  ];

  test("the set wins when its bonus is worth more than the better pieces", () => {
    const [best] = topGroupCombos(
      items,
      { Attack: 1, Defense: 0.1 },
      "Armament"
    );
    expect(best?.set).toBe("Hunter");
    expect(best?.items.map((item) => item.id)).toEqual([
      "hunter-hand",
      "hunter-garment",
    ]);
  });

  test("the better pieces win when the bonus is worth little", () => {
    const [best] = topGroupCombos(
      items,
      { Attack: 0.1, Defense: 1 },
      "Armament"
    );
    expect(best?.set).toBeNull();
    expect(best?.items.map((item) => item.id)).toEqual([
      "other-hand",
      "other-garment",
    ]);
  });
});

describe("taking items from other heroes", () => {
  test("lists the owner of taken items", () => {
    const items = syntheticInventory(SEED).map((item, index) =>
      index % 3 === 0
        ? { ...item, heroId: "Leonidas", level: 4, rarity: 3 }
        : item
    );
    const [best] = recommendBuilds(hero("HuaMulan"), items, { top: 1 });
    expect(best).toBeDefined();
    const fromLeonidas = (best?.items ?? []).filter(
      (item) => item.heroId === "Leonidas"
    );
    expect(best?.taken.map((taken) => taken.itemId)).toEqual(
      fromLeonidas.map((item) => item.id)
    );
    for (const taken of best?.taken ?? []) {
      expect(taken).toEqual({
        fromHeroId: "Leonidas",
        itemId: taken.itemId,
      });
    }
  });

  test("gain is measured against the hero's current gear", () => {
    const items = syntheticInventory(SEED);
    const worn = SLOT_IDS.map((slot) =>
      items.find((item) => item.slot === slot)
    );
    const wornIds = new Set(worn.map((item) => item?.id));
    const owned = items.map((item) =>
      wornIds.has(item.id) ? { ...item, heroId: "HuaMulan" } : item
    );
    const weights = heroWeights(hero("HuaMulan"));
    const current = buildScore(
      currentBuild("HuaMulan", owned),
      weights,
      "current"
    );
    const [best] = recommendBuilds(hero("HuaMulan"), owned);
    expect(currentBuild("HuaMulan", owned)).toHaveLength(SLOT_IDS.length);
    expect(best?.gain).toBeCloseTo((best?.score ?? 0) - current, DIGITS);
    expect(best?.gain).toBeGreaterThanOrEqual(0);
    expect(best?.gainRatio).toBeCloseTo((best?.gain ?? 0) / current, DIGITS);
    expect(best?.taken).toEqual([]);
  });

  test("no builds while a slot is empty", () => {
    const items = syntheticInventory(SEED).filter(
      (item) => item.slot !== "Neck"
    );
    expect(recommendBuilds(hero("HuaMulan"), items)).toEqual([]);
  });
});
