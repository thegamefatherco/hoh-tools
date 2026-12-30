import { describe, expect, test } from "bun:test";

import { parseQuery } from "@hoh-tools/city-layout/query";
import { emptyCitySetup } from "@hoh-tools/city-layout/setup";
import type { CitySetup } from "@hoh-tools/city-layout/setup";

import { BUILDING_VALUES, buildingRows } from "./building-rows";

const HOME = "LateGothicEra_Home_Average_3";
const EGYPT_HOME = "Egypt_Home_Average_4";
const FARM = "KingdomOfSicily_Farm_Domestic_1";

const SETUP: CitySetup = {
  ...emptyCitySetup(),
  inv: [
    { id: HOME, locks: [[0, 0, 0], null], qty: 2 },
    { id: "Unknown_Building", qty: 1 },
    { id: FARM, qty: 3 },
    { id: EGYPT_HOME, qty: 1 },
  ],
  order: [FARM, HOME],
};

const idsFor = (text: string): string[] =>
  buildingRows(SETUP, parseQuery(text)).map(({ row }) => row.id);

describe("buildingRows", () => {
  test("follows the player's order, and keeps each row's place in the inventory", () => {
    expect(
      buildingRows(SETUP, parseQuery("")).map(({ index, row }) => [
        row.id,
        index,
      ])
    ).toEqual([
      [FARM, 2],
      [HOME, 0],
      [EGYPT_HOME, 3],
    ]);
  });

  test("applies the typed filter, pins included", () => {
    expect(idsFor("type:home")).toEqual([HOME, EGYPT_HOME]);
    expect(idsFor("is:pinned")).toEqual([HOME]);
  });
});

describe("BUILDING_VALUES", () => {
  test("pins, and a size that reads the same either way round", () => {
    const rows = buildingRows(SETUP, parseQuery(""));
    expect(rows.map(BUILDING_VALUES.pinned)).toEqual(["no", "yes", "no"]);
    const [farm] = rows;
    if (farm === undefined) {
      throw new Error("No farm");
    }
    const turned = {
      ...farm,
      building: { ...farm.building, h: farm.building.w, w: farm.building.h },
    };
    expect(BUILDING_VALUES.size(turned)).toBe(BUILDING_VALUES.size(farm));
  });
});
