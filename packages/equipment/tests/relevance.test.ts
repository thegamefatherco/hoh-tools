import { describe, expect, test } from "bun:test";

import type { OwnedHero } from "../src/model.ts";
import { automaticPlan, heroWorth, strongestOf } from "../src/relevance.ts";
import { TIER_VALUES } from "../src/strength.ts";

const hero = (id: string, changes: Partial<OwnedHero> = {}): OwnedHero => ({
  ascension: 0,
  awakening: 0,
  id,
  level: 1,
  starUpId: null,
  ...changes,
});

describe("automatic plan", () => {
  test("a hero wearing gear is in use, whatever their tier", () => {
    expect(automaticPlan(hero("SiouxShaman"), true)).toBe("inUse");
    expect(automaticPlan(hero("JaneAusten"), true)).toBe("inUse");
  });

  test("without gear, tier B and up is for later and the rest unlikely", () => {
    expect(automaticPlan(hero("AlbertEinstein"), false)).toBe("later");
    expect(automaticPlan(hero("JaneAusten"), false)).toBe("later");
    expect(automaticPlan(hero("CecileFatiman"), false)).toBe("later");
    // C, D and F.
    expect(automaticPlan(hero("Menelaus"), false)).toBe("unlikely");
    expect(automaticPlan(hero("Shaolin"), false)).toBe("unlikely");
    expect(automaticPlan(hero("SiouxShaman"), false)).toBe("unlikely");
  });

  test("levels alone don't make a weak hero one for later", () => {
    expect(automaticPlan(hero("SiouxShaman", { level: 60 }), false)).toBe(
      "unlikely"
    );
  });
});

describe("hero worth", () => {
  const strong = hero("AbrahamLincoln", { ascension: 6, level: 60 });
  const levelled = hero("SiouxShaman", { ascension: 6, level: 60 });
  const strongest = strongestOf([strong, levelled, hero("JaneAusten")]);

  test("the strongest hero counts fully", () => {
    expect(heroWorth(strong, strongest)).toBe(1);
  });

  test("a new hero counts by tier", () => {
    expect(heroWorth(hero("JaneAusten"), strongest)).toBe(TIER_VALUES.B ?? 0);
    expect(heroWorth(hero("SiouxShaman"), strongest)).toBe(TIER_VALUES.F ?? 0);
  });

  test("levelling a hero never makes them count for less", () => {
    expect(heroWorth(levelled, strongest)).toBeGreaterThanOrEqual(
      heroWorth(hero("SiouxShaman"), strongest)
    );
  });

  test("no heroes, no strength", () => {
    expect(strongestOf([])).toBe(0);
    expect(heroWorth(hero("JaneAusten"), 0)).toBe(TIER_VALUES.B ?? 0);
  });
});
