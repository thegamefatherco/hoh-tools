import { describe, expect, test } from "bun:test";

import { cityById } from "../src/data.ts";
import { reconcileLayout } from "../src/edit.ts";
import { importGameCity } from "../src/game-import.ts";
import type { GameCity } from "../src/game-import.ts";
import { buildInput, toLocalLayout } from "../src/input.ts";
import { defaultState, emptyCitySetup } from "../src/setup.ts";
import type { CitySetup } from "../src/setup.ts";

const MAYAS = "Mayas_ChichenItza";
const HOME = "Mayas_Home_Priest_6";

/** Mayas with two homes (one rotated), two expansion ritual sites and a building from a newer game. */
const mayas: GameCity = {
  buildings: [
    // Expansion 31 placed Mayas_RitualSite_Average_1 here; it has been upgraded since.
    { id: "Mayas_RitualSite_Average_5", rot: 1, x: 44, y: 23 },
    { id: "Mayas_RitualSite_Premium_1", rot: 0, x: 27, y: 36 },
    { id: HOME, rot: 0, x: 31, y: 35 },
    { id: HOME, rot: 1, x: 35, y: 31 },
    { id: "Mayas_FromTheFuture_1", rot: 0, x: 27, y: 31 },
  ],
  cityId: MAYAS,
  expansions: [
    "Mayas_ChichenItza_1",
    "Mayas_ChichenItza_6",
    "Mayas_ChichenItza_31",
    "Mayas_ChichenItza_31",
    "Mayas_ChichenItza_999",
    "Capital_12",
  ],
};

const imported = (game: GameCity, previous: CitySetup = emptyCitySetup()) => {
  const result = importGameCity(game, previous);
  if (result === null) {
    throw new Error(`${game.cityId} did not import`);
  }
  return result;
};

/** The first starting expansion's corner: a free 4×4 spot. */
const startCorner = (cityId: string): { x: number; y: number } => {
  const city = cityById(cityId);
  const expansion = city?.exp.find((entry) => entry.n === city.init[0]);
  if (expansion === undefined) {
    throw new Error(`${cityId} has no starting expansion`);
  }
  return { x: expansion.x, y: expansion.y };
};

describe("importGameCity", () => {
  test("unlocks the known, non-starting expansions once", () => {
    expect(imported(mayas).setup.unlocked).toEqual([
      "Mayas_ChichenItza_6",
      "Mayas_ChichenItza_31",
    ]);
  });

  test("leaves out expansion buildings and reports unknown ones", () => {
    const { setup, unknown, placed } = imported(mayas);
    expect(setup.inv).toEqual([{ id: HOME, qty: 2 }]);
    expect(unknown).toEqual(["Mayas_FromTheFuture_1"]);
    expect(placed).toBe(2);
  });

  test("puts the buildings where the game has them, rotation included", () => {
    const { result } = imported(mayas).setup;
    expect(result).toEqual({
      placed: [1, 1],
      px: [31, 35],
      py: [35, 31],
      rot: [0, 1],
      sig: `${HOME}|${HOME}`,
    });
  });

  test("the imported layout is kept as is by the map", () => {
    const { setup } = imported(mayas);
    const input = buildInput(MAYAS, setup, defaultState().opts);
    if (setup.result === null) {
      throw new Error("No layout was imported");
    }
    expect(reconcileLayout(input, setup.result)).toEqual(
      toLocalLayout(setup.result, input)
    );
  });

  test("keeps weights, row order, culture values and the import marker", () => {
    const fountain = "TreasureHunt_Evolving_FountainOfYouth_1";
    const corner = startCorner("Capital");
    const game: GameCity = {
      buildings: [{ id: fountain, rot: 0, ...corner }],
      cityId: "Capital",
      expansions: [],
    };
    expect(imported(game).needsCulture).toEqual([fountain]);

    const previous: CitySetup = {
      ...emptyCitySetup(),
      imported: 123,
      inv: [{ cul: [2, 300], id: fountain, qty: 5 }],
      order: [fountain],
      weights: { coins: 3 },
    };
    const { setup, needsCulture } = imported(game, previous);
    expect(needsCulture).toEqual([]);
    expect(setup.inv).toEqual([{ cul: [2, 300], id: fountain, qty: 1 }]);
    expect(setup.weights).toEqual({ coins: 3 });
    expect(setup.order).toEqual([fountain]);
    expect(setup.imported).toBe(123);
  });

  test("pins immovable buildings at their place", () => {
    const corner = startCorner("Ithaka");
    const game: GameCity = {
      buildings: [{ id: "Ithaka_City_CityHall_2", rot: 0, ...corner }],
      cityId: "Ithaka",
      expansions: [],
    };
    expect(imported(game).setup.inv).toEqual([
      {
        id: "Ithaka_City_CityHall_2",
        locks: [[corner.x, corner.y, 0]],
        qty: 1,
      },
    ]);
  });

  test("ignores cities the game data doesn't know", () => {
    expect(
      importGameCity(
        { buildings: [], cityId: "Atlantis", expansions: [] },
        emptyCitySetup()
      )
    ).toBeNull();
  });
});
