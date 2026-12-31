import { describe, expect, test } from "bun:test";

import {
  defaultState,
  emptyCitySetup,
  hasPendingChanges,
  inventorySignature,
} from "@hoh-tools/city-layout/setup";
import type { CitySetup } from "@hoh-tools/city-layout/setup";

import {
  changeLevel,
  commitEdit,
  markImported,
  markSynced,
  orderedRows,
  reduce,
  reorderRows,
  unpinRow,
  withoutSyncMarks,
} from "./state";

const HOME_42 = "LateGothicEra_Home_Average_3";
const HOME_41 = "LateGothicEra_Home_Average_2";
/** Same family, different footprint (4×3 instead of 3×3). */
const EGYPT_HOME = "Egypt_Home_Average_4";
const FARM = "KingdomOfSicily_Farm_Domestic_1";

const setupWith = (inv: CitySetup["inv"]): CitySetup => {
  const setup = { ...emptyCitySetup(), inv };
  return {
    ...setup,
    result: {
      placed: [],
      px: [],
      py: [],
      rot: [],
      sig: inventorySignature(inv),
    },
  };
};

describe("orderedRows", () => {
  test("inventory order without an explicit order", () => {
    const setup = setupWith([
      { id: HOME_42, qty: 1 },
      { id: FARM, qty: 1 },
    ]);
    expect(orderedRows(setup).map(({ index }) => index)).toEqual([0, 1]);
  });

  test("follows order, ignores stale ids and appends missing rows", () => {
    const setup = {
      ...setupWith([
        { id: HOME_42, qty: 1 },
        { id: FARM, qty: 1 },
        { id: HOME_41, qty: 1 },
      ]),
      order: ["gone", FARM, HOME_42],
    };
    expect(orderedRows(setup).map(({ row }) => row.id)).toEqual([
      FARM,
      HOME_42,
      HOME_41,
    ]);
  });
});

describe("reorderRows", () => {
  test("changes the display order only", () => {
    const setup = setupWith([
      { id: HOME_42, qty: 2 },
      { id: FARM, qty: 1 },
      { id: HOME_41, qty: 1 },
    ]);
    const next = reorderRows(HOME_41, HOME_42)(setup);
    expect(next.order).toEqual([HOME_41, HOME_42, FARM]);
    expect(next.inv).toBe(setup.inv);
    expect(next.result).toBe(setup.result);
  });

  test("unknown ids leave the setup alone", () => {
    const setup = setupWith([{ id: HOME_42, qty: 1 }]);
    expect(reorderRows("nope", HOME_42)(setup)).toBe(setup);
  });
});

describe("changeLevel", () => {
  test("same footprint keeps pins and the stored layout", () => {
    const setup = {
      ...setupWith([
        { id: FARM, qty: 1 },
        { id: HOME_42, locks: [[1, 2, 0]], qty: 2 },
      ]),
      order: [HOME_42, FARM],
    } satisfies CitySetup;
    const { notice, setup: next } = changeLevel(setup, 1, HOME_41);
    expect(notice).toBeNull();
    expect(next.inv[1]).toEqual({
      cul: undefined,
      id: HOME_41,
      locks: [[1, 2, 0]],
      qty: 2,
    });
    expect(next.order).toEqual([HOME_41, FARM]);
    expect(next.result?.sig).toBe(inventorySignature(next.inv));
  });

  test("a different footprint drops pins and leaves the layout stale", () => {
    const setup = setupWith([{ id: HOME_42, locks: [[1, 2, 0]], qty: 1 }]);
    const { notice, setup: next } = changeLevel(setup, 0, EGYPT_HOME);
    expect(notice).toContain("Pins dropped");
    expect(next.inv[0].locks).toBeUndefined();
    expect(next.result?.sig).toBe(setup.result?.sig);
    expect(next.result?.sig).not.toBe(inventorySignature(next.inv));
  });

  test("a level already listed absorbs the row", () => {
    const setup = setupWith([
      { id: HOME_41, locks: [null, [3, 4, 1]], qty: 2 },
      { id: FARM, qty: 1 },
      { id: HOME_42, locks: [[5, 6, 0]], qty: 1 },
    ]);
    const { notice, setup: next } = changeLevel(setup, 0, HOME_42);
    expect(notice).toContain("Merged");
    expect(next.inv).toEqual([
      { id: FARM, qty: 1 },
      { id: HOME_42, locks: [[5, 6, 0], null, [3, 4, 1]], qty: 3 },
    ]);
  });

  test("the same id is a no-op", () => {
    const setup = setupWith([{ id: HOME_42, qty: 1 }]);
    expect(changeLevel(setup, 0, HOME_42).setup).toBe(setup);
  });
});

describe("unpinRow", () => {
  test("clears one row's pins", () => {
    const setup = setupWith([
      { id: HOME_42, locks: [[1, 2, 0]], qty: 1 },
      { id: FARM, locks: [[3, 4, 0]], qty: 1 },
    ]);
    const next = unpinRow(0)(setup);
    expect(next.inv[0].locks).toBeUndefined();
    expect(next.inv[1].locks).toEqual([[3, 4, 0]]);
  });
});

describe("commitEdit", () => {
  test("sets the layout and changes pins in one step", () => {
    const setup = setupWith([
      { id: HOME_42, locks: [[1, 2, 0]], qty: 2 },
      { id: FARM, qty: 1 },
    ]);
    const result = {
      placed: [1, 1, 0],
      px: [5, 9, 0],
      py: [6, 9, 0],
      rot: [1, 0, 0],
      sig: inventorySignature(setup.inv),
    };
    const next = commitEdit(result, [
      { index: 0, pin: [5, 6, 1], row: 0 },
      { index: 0, pin: null, row: 1 },
    ])(setup);
    expect(next.result).toEqual(result);
    expect(next.inv[0].locks).toEqual([[5, 6, 1]]);
    expect(next.inv[1].locks).toEqual([null]);
    expect(setup.inv[0].locks).toEqual([[1, 2, 0]]);
  });
});

describe("game sync", () => {
  test("a synced city has pending changes only while it differs", () => {
    const setup = markSynced(42)(setupWith([{ id: FARM, qty: 2 }]));
    expect(setup.imported).toBe(42);
    expect(hasPendingChanges(setup)).toBe(false);
    const changed = { ...setup, inv: [{ id: FARM, qty: 3 }] };
    expect(hasPendingChanges(changed)).toBe(true);
    expect(hasPendingChanges({ ...changed, inv: setup.inv })).toBe(false);
  });

  test("a preset or a loaded setup counts as the player's own", () => {
    const synced = reduce(defaultState(), {
      type: "update-city",
      update: () => markSynced(42)(setupWith([{ id: FARM, qty: 2 }])),
    });
    const preset = markSynced(1)(setupWith([{ id: HOME_42, qty: 1 }]));
    const { Capital } = reduce(synced, {
      city: "Capital",
      setup: preset,
      type: "apply-preset",
    }).cities;
    expect(Capital && hasPendingChanges(Capital)).toBe(true);

    const loaded = withoutSyncMarks(synced).cities.Capital;
    expect(loaded && hasPendingChanges(loaded)).toBe(true);
    expect(loaded?.imported).toBe(42);
  });
});

describe("game import", () => {
  test("replaces another city's setup without switching to it", () => {
    const setup = { ...setupWith([{ id: FARM, qty: 2 }]), imported: 5 };
    const state = reduce(defaultState(), {
      city: "Egypt",
      setup,
      type: "import-game",
    });
    expect(state.city).toBe("Capital");
    expect(state.cities.Egypt).toEqual(setup);
  });

  test("a preset keeps the capture the player already saw", () => {
    const seen = reduce(defaultState(), {
      type: "update-city",
      update: markImported(42),
    });
    const state = reduce(seen, {
      city: "Capital",
      setup: setupWith([{ id: HOME_42, qty: 1 }]),
      type: "apply-preset",
    });
    expect(state.cities.Capital?.imported).toBe(42);
    expect(state.cities.Capital?.inv).toEqual([{ id: HOME_42, qty: 1 }]);
  });
});
