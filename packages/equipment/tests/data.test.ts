import { describe, expect, test } from "bun:test";

import {
  CLASS_IDS,
  GROUPS,
  HERO_COLORS,
  HEROES,
  RARITIES,
  SETS,
  attributeName,
  className,
  colorName,
  heroById,
  heroName,
  heroWeights,
  itemName,
  rarityName,
  saleEmbers,
  setById,
  setDescription,
  setName,
  slotName,
  statName,
} from "../src/data.ts";

const bonuses = (id: string): [string, string][] | undefined =>
  setById(id)?.bonuses.map((bonus) => [bonus.stat, bonus.calc]);

describe("game data", () => {
  test("slot groups", () => {
    expect([...GROUPS.entries()]).toEqual([
      ["Armament", ["Hand", "Garment"]],
      ["Adornment", ["Hat", "Neck", "Ring"]],
    ]);
  });

  test("every set belongs to a slot group", () => {
    expect(SETS.length).toBe(49);
    for (const set of SETS) {
      expect(GROUPS.has(set.group)).toBe(true);
      expect(set.bonuses.length).toBeGreaterThan(0);
    }
  });

  test("set bonus calc follows the game's description", () => {
    expect(bonuses("Hunter")).toEqual([["Attack", "add"]]);
    expect(bonuses("Worker")).toEqual([["Defense", "add"]]);
    expect(bonuses("Warrior")).toEqual([["Attack", "mul"]]);
    expect(bonuses("Maori")).toEqual([["AttackSpeed", "add"]]);
    expect(bonuses("Countess")).toEqual([
      ["BurnDamageAmp", "add"],
      ["Attack", "mul"],
    ]);
    expect(bonuses("Statesman")).toEqual([
      ["Defense", "mul"],
      ["BaseDamage", "mul"],
    ]);
    expect(setById("Hunter")?.bonuses[0]?.value).toBe(15);
  });

  test("ember tables, by rarity and level", () => {
    expect(RARITIES.map((rarity) => [rarity.id, rarity.maxLevel])).toEqual([
      [2, 4],
      [3, 8],
      [4, 12],
      [5, 16],
    ]);
    expect(saleEmbers(2, 4)).toBe(47);
    expect(saleEmbers(5, 16)).toBe(18_000);
  });

  test("every hero has an element colour", () => {
    for (const hero of HEROES) {
      expect<readonly string[]>(HERO_COLORS).toContain(hero.color);
    }
    expect(heroById("WilliamTell")?.color).toBe("blue");
    expect(heroById("Leonidas")?.color).toBe("red");
    expect(colorName("purple")).toBe("Purple");
  });

  test("hero classes, by display name", () => {
    expect(CLASS_IDS).toHaveLength(6);
    expect(CLASS_IDS.map(className)).toEqual(
      CLASS_IDS.map(className).toSorted((left, right) =>
        left.localeCompare(right)
      )
    );
  });

  test("hero weights prefer the star-up's", () => {
    const own = heroWeights({ id: "WilliamTell", starUpId: null });
    const starred = heroWeights({
      id: "WilliamTell",
      starUpId: "WilliamTellLegendary",
    });
    expect(own).toBe(heroById("WilliamTell")?.weights ?? {});
    expect(starred).not.toBe(own);
    expect(starred.Attack).toBe(1.794);
    expect(heroWeights({ id: "Nobody", starUpId: null })).toEqual({});
  });
});

describe("names", () => {
  test("from loca", () => {
    expect(heroName("JapaneseShogun")).toBe("Kondo Isami");
    expect(setName("Adventurer")).toBe("Adventurer's Set");
    expect(itemName("Adventurer", "Hat")).toBe("Adventurer's Fedora");
    expect(slotName("Ring")).toBe("Ring");
    expect(rarityName(5)).toBe("Legendary");
    expect(rarityName(2)).toBe("Uncommon");
    expect(statName("Attack")).toBe("Attack");
    expect(statName("Attack", "mul")).toBe("Attack %");
    expect(attributeName("MaxHitPointsBonus")).toBe("Hit Points %");
    expect(className("AreaAttacker")).toBe("Area Attacker");
    expect(setDescription("Hunter")).toBe("Attack +15");
  });

  test("fall back to the id", () => {
    expect(heroName("SomeNewHero")).toBe("Some New Hero");
    expect(setName("BrandNew")).toBe("Brand New");
    expect(rarityName(9)).toBe("Rarity 9");
  });
});
