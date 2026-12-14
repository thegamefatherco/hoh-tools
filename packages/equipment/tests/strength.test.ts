import { describe, expect, test } from "bun:test";

import { HEROES, STAR_UPS } from "../src/data.ts";
import type { OwnedHero } from "../src/model.ts";
import {
  TIER_VALUES,
  gearedStrength,
  heroGrowth,
  heroStrength,
  heroTier,
} from "../src/strength.ts";

const hero = (id: string, changes: Partial<OwnedHero> = {}): OwnedHero => ({
  ascension: 0,
  awakening: 0,
  id,
  level: 1,
  starUpId: null,
  ...changes,
});

describe("hero growth", () => {
  test("a new hero has not grown", () => {
    expect(heroGrowth(hero("Leonidas"))).toBeCloseTo(1, 9);
  });

  test("levels, ascensions and awakenings never weaken a hero", () => {
    for (const { id } of HEROES) {
      const base = heroGrowth(hero(id, { level: 40, ascension: 3 }));
      expect(heroGrowth(hero(id, { level: 41, ascension: 3 }))).toBeGreaterThan(
        base
      );
      expect(heroGrowth(hero(id, { level: 40, ascension: 4 }))).toBeGreaterThan(
        base
      );
      let previous = base;
      for (let awakening = 1; awakening <= 5; awakening += 1) {
        const next = heroGrowth(
          hero(id, { ascension: 3, awakening, level: 40 })
        );
        expect(next).toBeGreaterThanOrEqual(previous);
        previous = next;
      }
    }
  });

  test("battle boosts count", () => {
    const boosted = heroGrowth(hero("Tutankhamun", { level: 40 }), [
      { calc: "mul", stat: "Defense", value: 0.75 },
    ]);
    const plain = heroGrowth(hero("Tutankhamun", { level: 40 }));
    expect(boosted / plain).toBeCloseTo(Math.sqrt(1.75), 9);
  });
});

describe("hero tiers", () => {
  test("every hero has a tier the score knows, in any mode", () => {
    for (const { id } of HEROES) {
      for (const mode of ["Campaign", "TeslaStorm", "ATH", "FallOfTroy"]) {
        expect(TIER_VALUES[heroTier(hero(id), mode)]).toBeDefined();
      }
    }
  });

  test("modes differ, and unknown ones use the campaign's", () => {
    expect(heroTier(hero("AbrahamLincoln"), "FallOfTroy")).toBe("D");
    expect(heroTier(hero("AbrahamLincoln"), "Campaign")).toBe("S");
    expect(heroTier(hero("AbrahamLincoln"), "NoSuchMode")).toBe("S");
    expect(heroTier(hero("Nobody"), "Campaign")).toBe("C");
  });

  test("a starred up hero has the star-up's tier", () => {
    const starUp = STAR_UPS.find((def) => def.id === "WilliamTellLegendary");
    expect(
      heroTier(hero("WilliamTell", { starUpId: starUp?.id }), "Campaign")
    ).toBe(starUp?.tiers.Campaign ?? "missing");
  });
});

describe("hero strength", () => {
  const strong = hero("AbrahamLincoln", { ascension: 6, level: 60 });

  test("a levelled hero beats the same hero fresh, in perfect gear", () => {
    const context = { tierMode: "Campaign" };
    expect(gearedStrength(heroStrength(strong, context), 0)).toBeGreaterThan(
      gearedStrength(heroStrength(hero("AbrahamLincoln"), context), 1)
    );
  });

  test("a colour advantage raises it", () => {
    const even = heroStrength(strong, { tierMode: "Campaign" });
    const ahead = heroStrength(strong, {
      matchup: { dealt: 1.25, taken: 0.8 },
      tierMode: "Campaign",
    });
    expect(ahead / even).toBeCloseTo(1.25, 9);
  });
});
