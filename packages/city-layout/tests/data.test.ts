import { describe, expect, test } from "bun:test";

import golden from "../fixtures/golden.json" with { type: "json" };
import referenceData from "../fixtures/reference_data.json" with { type: "json" };
import {
  BUILDINGS,
  CITIES,
  buildingById,
  buildingCode,
  cultureOf,
  displayName,
  limitOf,
  termsOf,
  workshopProduct,
} from "../src/data.ts";
import gamedata from "../src/generated/gamedata.json" with { type: "json" };

const PREFIX = "building.Building_";
const RATE_DIGITS = 6;
const BASE_DIGITS = 3;

describe("data build", () => {
  test("generated data equals the reference extract", () => {
    expect(gamedata).toEqual(referenceData as typeof gamedata);
  });

  test("12 cities", () => {
    expect(CITIES.length).toBe(12);
  });
});

describe("derived terms", () => {
  for (const expected of golden.derivedTerms) {
    test(expected.name, () => {
      const building = buildingById(expected.id.replace(PREFIX, ""));
      if (building === undefined) {
        throw new Error(`Missing building ${expected.id}`);
      }
      expect(displayName(building)).toBe(expected.name);
      expect([building.w, building.h]).toEqual(expected.size);
      expect(building.m ?? 0).toBe(expected.maxHappiness);
      const culture = cultureOf(building);
      expect(
        culture ? { points: culture[1], range: culture[0] } : null
      ).toEqual(expected.culture);
      expect(limitOf(building)).toEqual(expected.limit);
      const terms = termsOf(building);
      expect(terms.length).toBe(expected.terms.length);
      for (const [index, term] of terms.entries()) {
        const want = expected.terms[index];
        expect(term.category).toBe(want.category);
        expect(term.k).toBeCloseTo(want.ratePerPointPerHour, RATE_DIGITS);
        expect(term.base).toBeCloseTo(want.basePerHour, BASE_DIGITS);
        expect(term.percent).toBe(want.percentType);
      }
    });
  }
});

const codeOfFamily = (family: string): string => {
  const building = BUILDINGS.find((candidate) => candidate.g === family);
  if (building === undefined) {
    throw new Error(`Missing family ${family}`);
  }
  return buildingCode(building);
};

describe("building codes", () => {
  test.each([
    ["averageHome", "H"],
    ["ruralFarm", "RF"],
    ["domesticFarm", "DF"],
    ["premiumHome", "PH"],
    ["cityHall", "CH"],
    ["collectableMinoanWatchtowerV2", "MW"],
    ["heavyInfantryBarracks", "HIB"],
  ])("%s -> %s", (family, code) => {
    expect(codeOfFamily(family)).toBe(code);
  });

  for (const city of CITIES) {
    test(`codes are unique per family in ${city.id}`, () => {
      const familyByCode = new Map<string, string>();
      const clashes: string[] = [];
      for (const building of BUILDINGS) {
        if (building.c.includes(city.id)) {
          const code = buildingCode(building);
          const family = building.g ?? building.t;
          const other = familyByCode.get(code);
          if (other !== undefined && other !== family) {
            clashes.push(`${code}: ${other} / ${family}`);
          }
          familyByCode.set(code, family);
        }
      }
      expect(clashes).toEqual([]);
    });
  }
});

describe("workshop products", () => {
  test.each([
    ["BronzeAge_Workshop_Tailor_1", "wool"],
    ["RomanEmpire_Workshop_Tailor_1", "cape"],
    ["Egypt_Workshop_Goldsmith_6", null],
  ])("%s -> %s", (id, product) => {
    const building = buildingById(id);
    if (building === undefined) {
      throw new Error(`Missing building ${id}`);
    }
    expect(workshopProduct(building)).toBe(product);
  });

  test("non-workshops have no product", () => {
    const farm = BUILDINGS.find((building) => building.t === "farm");
    expect(farm && workshopProduct(farm)).toBeNull();
  });
});
