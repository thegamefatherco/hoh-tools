import { describe, expect, test } from "bun:test";

import {
  AUTO_EQUIP_MIN_GAIN,
  EQUIPMENT_CAP,
  SLOT_IDS,
  saleEmbers,
} from "../src/data.ts";
import type { OwnedHero, OwnedItem } from "../src/model.ts";
import type { PlanOverrides } from "../src/relevance.ts";
import { reviewInventory } from "../src/review.ts";
import type { InventoryReview, ItemReview } from "../src/review.ts";
import { FIXTURE_HEROES, FIXTURE_ITEMS } from "./fixture.ts";

const HERO: OwnedHero = {
  ascension: 0,
  awakening: 0,
  id: "HuaMulan",
  level: 1,
  starUpId: null,
};

const MAINS: Readonly<Record<string, string>> = {
  Garment: "Defense",
  Hand: "Attack",
  Hat: "AttackBonus",
  Neck: "AttackBonus",
  Ring: "AttackBonus",
};

const piece = (
  slot: string,
  overrides: Partial<OwnedItem> = {}
): OwnedItem => ({
  heroId: null,
  id: `${slot}-${overrides.rarity ?? 3}-${overrides.level ?? 8}`,
  level: 8,
  main: MAINS[slot] ?? "Attack",
  rarity: 3,
  set: ["Hand", "Garment"].includes(slot) ? "Warrior" : "Jackal",
  slot,
  subs: [],
  ...overrides,
});

/** Hua Mulan in Rare level 8 gear, an Uncommon spare per slot and one unlevelled Legendary Ring. */
const inventory = (): OwnedItem[] => [
  ...SLOT_IDS.map((slot) => piece(slot, { heroId: "HuaMulan" })),
  ...SLOT_IDS.map((slot) =>
    piece(slot, { level: 4, rarity: 2, set: "Squire" })
  ),
  piece("Ring", { id: "legendary-ring", level: 1, rarity: 5 }),
];

const reviewOf = (review: InventoryReview, id: string): ItemReview => {
  const found = review.items.find((entry) => entry.item.id === id);
  if (found === undefined) {
    throw new Error(`No review for ${id}`);
  }
  return found;
};

describe("inventory review", () => {
  const review = reviewInventory(inventory(), [HERO], {
    k: 1,
    slotK: 1,
    top: 1,
  });

  test("worn items and build items are keepers", () => {
    for (const slot of SLOT_IDS) {
      const worn = reviewOf(review, `${slot}-3-8`);
      expect(worn.verdict).toBe("keeper");
      expect(worn.reasons).toContain("equipped");
      expect(worn.bestHeroId).toBe("HuaMulan");
    }
    const builds = review.builds.HuaMulan ?? [];
    expect(builds).toHaveLength(1);
    for (const item of builds[0]?.items ?? []) {
      expect(reviewOf(review, item.id).reasons).toContain("build");
    }
  });

  test("the unlevelled legendary is kept for its potential and worth levelling", () => {
    const ring = reviewOf(review, "legendary-ring");
    expect(ring.verdict).toBe("keeper");
    expect(ring.reasons).toContain("topSlot");
    expect(ring.reasons).not.toContain("build");
    expect(ring.worthLevelling).toHaveLength(1);
    const [advice] = ring.worthLevelling;
    expect(advice).toMatchObject({ heroId: "HuaMulan", plan: "inUse" });
    expect(
      (advice?.potentialFit ?? 0) - (advice?.currentFit ?? 0)
    ).toBeGreaterThanOrEqual(AUTO_EQUIP_MIN_GAIN);
    expect(advice?.potentialFit).toBe(ring.fit);
  });

  test("weaker spares are sell candidates with the sale embers", () => {
    for (const slot of SLOT_IDS) {
      const spare = reviewOf(review, `${slot}-2-4`);
      expect(spare.verdict).toBe("sell");
      expect(spare.reasons).toEqual([]);
      expect(spare.sellEmbers).toBe(saleEmbers(2, 4));
      // Already at max level: nothing to level.
      expect(spare.worthLevelling).toEqual([]);
    }
    expect(review.sellCount).toBe(SLOT_IDS.length);
    expect(review.sellEmbers).toBe(SLOT_IDS.length * saleEmbers(2, 4));
  });

  test("locked items are never sell candidates", () => {
    const locked = reviewInventory(inventory(), [HERO], {
      k: 1,
      locked: ["Hand-2-4"],
      slotK: 1,
      top: 1,
    });
    expect(reviewOf(locked, "Hand-2-4")).toMatchObject({
      reasons: ["locked"],
      verdict: "keeper",
    });
    expect(locked.sellCount).toBe(review.sellCount - 1);
    expect(locked.sellEmbers).toBe(review.sellEmbers - saleEmbers(2, 4));
  });

  test("count against the cap", () => {
    expect(review.count).toBe(11);
    expect(review.cap).toBe(EQUIPMENT_CAP);
    expect(review.overCap).toBe(0);
    const many = Array.from({ length: EQUIPMENT_CAP + 3 }, (_, index) =>
      piece("Hand", { id: `spare-${index}`, level: 4, rarity: 2 })
    );
    expect(reviewInventory(many, [HERO], { slotK: 1 }).overCap).toBe(3);
  });

  test("heroes without recommendation weights are skipped", () => {
    const unknown = reviewInventory(inventory(), [{ ...HERO, id: "NotAHero" }]);
    expect(unknown.builds).toEqual({});
    expect(reviewOf(unknown, "legendary-ring")).toMatchObject({
      bestHeroId: null,
      bestHeroPlan: null,
      fit: 0,
      value: 0,
      verdict: "sell",
      worthLevelling: [],
    });
  });
});

const heroesNamed = ({ bestHeroId, worthLevelling }: ItemReview): string[] => [
  ...(bestHeroId === null ? [] : [bestHeroId]),
  ...worthLevelling.map(({ heroId }) => heroId),
];

const planned = (plans: PlanOverrides): InventoryReview =>
  reviewInventory(FIXTURE_ITEMS, FIXTURE_HEROES, { plans });

describe("the heroes items are kept for", () => {
  const review = reviewInventory(FIXTURE_ITEMS, FIXTURE_HEROES);
  test("weak heroes without gear are never named, geared and strong ones are", () => {
    // Sitting Bull, Itzamnaaj Bahlam III, Xueting Fuyu and Hasan Pasha.
    for (const id of [
      "SiouxShaman",
      "MayanAstronomer",
      "Shaolin",
      "OttomanGeneral",
    ]) {
      expect(review.plans[id]).toBe("unlikely");
    }
    expect(review.plans.JaneAusten).toBe("later");
    expect(review.plans.HuaMulan).toBe("inUse");
    for (const entry of review.items) {
      for (const heroId of heroesNamed(entry)) {
        expect(review.plans[heroId]).not.toBe("unlikely");
      }
    }
  });

  test("only heroes in use or for later protect items", () => {
    const relevant = FIXTURE_HEROES.filter(
      ({ id }) => review.plans[id] !== "unlikely"
    );
    const alone = reviewInventory(FIXTURE_ITEMS, relevant);
    expect(review.items.map(({ verdict }) => verdict)).toEqual(
      alone.items.map(({ verdict }) => verdict)
    );
    // Builds are still there for every hero.
    expect(Object.keys(review.builds)).toHaveLength(FIXTURE_HEROES.length);
  });

  test("a sell candidate is never worth levelling, and has enough better pieces", () => {
    for (const entry of review.items) {
      if (entry.verdict === "sell") {
        expect(entry.worthLevelling).toEqual([]);
        expect(entry.betterOwned).toBeGreaterThanOrEqual(5);
      }
    }
  });

  test("advice is for the wearer, else one hero per plan with those in use first", () => {
    const advised = review.items.filter(
      ({ worthLevelling }) => worthLevelling.length > 0
    );
    expect(advised.length).toBeGreaterThan(0);
    for (const { item, worthLevelling } of advised) {
      const plans = worthLevelling.map(({ plan }) => plan);
      expect([["inUse"], ["later"], ["inUse", "later"]]).toContainEqual(plans);
      if (item.heroId !== null) {
        expect(worthLevelling.map(({ heroId }) => heroId)).toEqual([
          item.heroId,
        ]);
      }
    }
  });

  test("a strong hero is named over a weaker one the item fits better", () => {
    const [first, second] = [HERO, { ...HERO, id: "SiouxShaman" }];
    const items = [
      piece("Hand", { heroId: first.id, id: "a" }),
      piece("Garment", { heroId: second.id, id: "b" }),
      ...FIXTURE_ITEMS.filter(({ heroId }) => heroId === null),
    ];
    const both = reviewInventory(items, [first, second]);
    const weakOnly = reviewInventory(items, [second]);
    const outranked = both.items.filter(
      (entry) =>
        entry.bestHeroId === first.id &&
        reviewOf(weakOnly, entry.item.id).fit > entry.fit
    );
    expect(outranked.length).toBeGreaterThan(0);
  });

  test("the player's own plans win", () => {
    const without = planned({ HuaMulan: "unlikely", JaneAusten: "unlikely" });
    expect(without.items.flatMap(heroesNamed)).not.toContain("JaneAusten");
    expect(without.items.flatMap(heroesNamed)).not.toContain("HuaMulan");
    // What she wears is still not for sale.
    for (const { item, verdict } of without.items) {
      if (item.heroId === "HuaMulan") {
        expect(verdict).toBe("keeper");
      }
    }
    // Unlikely by default: planned for later, more items are kept.
    expect(review.plans.Menelaus).toBe("unlikely");
    const withMenelaus = planned({ Menelaus: "later" });
    expect(withMenelaus.plans.Menelaus).toBe("later");
    expect(withMenelaus.sellCount).toBeLessThan(review.sellCount);
  });

  test("with only weak heroes, items are kept for them", () => {
    const weak = reviewInventory(
      inventory().map((item) => ({ ...item, heroId: null })),
      [{ ...HERO, id: "SiouxShaman" }],
      { slotK: 1 }
    );
    expect(weak.plans).toEqual({ SiouxShaman: "unlikely" });
    expect(weak.sellCount).toBeLessThan(weak.count);
    expect(weak.items.every(({ bestHeroId }) => bestHeroId !== null)).toBe(
      true
    );
  });
});
