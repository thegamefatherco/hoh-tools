import { describe, expect, test } from "bun:test";

import sampleSetup from "../fixtures/sample-setup.json" with { type: "json" };
import { BUILDINGS, buildingById } from "../src/data.ts";
import {
  BLOCKED,
  canPlaceAt,
  FREE,
  moveItem,
  occupancyOf,
  placeFirstFit,
  reconcileLayout,
  rotateItem,
  stashItem,
} from "../src/edit.ts";
import { createEngine } from "../src/engine.ts";
import { projectRect, unprojectPoint, WATER } from "../src/geometry.ts";
import type { EngineInput, Layout } from "../src/input.ts";
import { buildInput, toStoredResult } from "../src/input.ts";
import { itemDims } from "../src/scoring.ts";
import { parseState } from "../src/setup.ts";
import type { CitySetup, Options } from "../src/setup.ts";
import { layoutProblem } from "../src/validate.ts";

const HOMES_ROW = 1;

const loadSample = (): { options: Options; setup: CitySetup } => {
  const parsed = parseState(sampleSetup);
  if (!parsed.ok || parsed.state.cities.Capital === undefined) {
    throw new Error("The sample setup does not load");
  }
  return { options: parsed.state.opts, setup: parsed.state.cities.Capital };
};

const { options, setup } = loadSample();
const baseInput = buildInput("Capital", setup, options);
const baseLayout = createEngine(baseInput).initial();
const baseResult = toStoredResult(baseLayout, baseInput);

/** Game positions of the placed items of a building, in item order. */
const positionsOf = (
  input: EngineInput,
  layout: Layout,
  buildingId: string
): string[] =>
  input.items.flatMap((item, index) =>
    item.buildingId === buildingId && layout.placed[index]
      ? [
          `${layout.px[index] + input.x0},${layout.py[index] + input.y0},${layout.rot[index]}`,
        ]
      : []
  );

const placedCount = (layout: Layout): number =>
  layout.placed.filter(Boolean).length;

describe("reconcileLayout", () => {
  test("the same building list keeps the layout as it is", () => {
    expect(reconcileLayout(baseInput, baseResult)).toEqual(baseLayout);
  });

  test("no result: only pins are placed", () => {
    const layout = reconcileLayout(baseInput, null);
    expect(placedCount(layout)).toBe(0);
  });

  test("an added building waits in the inventory; the rest stay", () => {
    const extra = BUILDINGS.find(
      (building) => !setup.inv.some((row) => row.id === building.id)
    );
    if (!extra) {
      throw new Error("No building to add");
    }
    const input = buildInput(
      "Capital",
      { ...setup, inv: [...setup.inv, { id: extra.id, qty: 1 }] },
      options
    );
    const layout = reconcileLayout(input, baseResult);
    expect(layoutProblem(input, layout)).toBeNull();
    expect(layout.placed.at(-1)).toBe(0);
    expect(placedCount(layout)).toBe(placedCount(baseLayout));
    for (const row of setup.inv) {
      expect(positionsOf(input, layout, row.id)).toEqual(
        positionsOf(baseInput, baseLayout, row.id)
      );
    }
  });

  test("a removed building leaves the others where they were", () => {
    const homes = setup.inv[HOMES_ROW];
    const input = buildInput(
      "Capital",
      {
        ...setup,
        inv: setup.inv.map((row, index) =>
          index === HOMES_ROW ? { ...row, qty: row.qty - 1 } : row
        ),
      },
      options
    );
    const layout = reconcileLayout(input, baseResult);
    expect(layoutProblem(input, layout)).toBeNull();
    expect(layout.placed.every(Boolean)).toBe(true);
    expect(positionsOf(input, layout, homes.id)).toEqual(
      positionsOf(baseInput, baseLayout, homes.id).slice(0, -1)
    );
  });

  test("another building in a row goes to the inventory", () => {
    const homes = setup.inv[HOMES_ROW];
    const from = buildingById(homes.id);
    const other = BUILDINGS.find(
      (building) =>
        from !== undefined &&
        (building.w !== from.w || building.h !== from.h) &&
        !building.wa &&
        !setup.inv.some((row) => row.id === building.id)
    );
    if (!other) {
      throw new Error("No building with another footprint");
    }
    const input = buildInput(
      "Capital",
      {
        ...setup,
        inv: setup.inv.map((row, index) =>
          index === HOMES_ROW ? { id: other.id, qty: row.qty } : row
        ),
      },
      options
    );
    const layout = reconcileLayout(input, baseResult);
    expect(layoutProblem(input, layout)).toBeNull();
    expect(positionsOf(input, layout, other.id)).toEqual([]);
    expect(placedCount(layout)).toBe(placedCount(baseLayout) - homes.qty);
  });

  test("buildings on an expansion that is locked again go to the inventory", () => {
    const input = buildInput("Capital", { ...setup, unlocked: [] }, options);
    const layout = reconcileLayout(input, baseResult);
    expect(layoutProblem(input, layout)).toBeNull();
    expect(placedCount(layout)).toBeGreaterThan(0);
    expect(placedCount(layout)).toBeLessThan(placedCount(baseLayout));
    for (const row of setup.inv) {
      const before = new Set(positionsOf(baseInput, baseLayout, row.id));
      for (const position of positionsOf(input, layout, row.id)) {
        expect(before.has(position)).toBe(true);
      }
    }
  });

  test("pins win over old positions", () => {
    const homes = baseInput.items
      .map((item, index) => ({ index, item }))
      .filter(({ item }) => item.row === HOMES_ROW);
    const [first, second] = homes;
    const target: [number, number, number] = [
      baseResult.px[second.index],
      baseResult.py[second.index],
      baseResult.rot[second.index],
    ];
    const input = buildInput(
      "Capital",
      {
        ...setup,
        inv: setup.inv.map((row, index) =>
          index === HOMES_ROW ? { ...row, locks: [target] } : row
        ),
      },
      options
    );
    const layout = reconcileLayout(input, baseResult);
    expect(layoutProblem(input, layout)).toBeNull();
    expect(layout.px[first.index] + input.x0).toBe(target[0]);
    expect(layout.py[first.index] + input.y0).toBe(target[1]);
    // The home that stood on the pin takes the pinned home's old spot instead.
    expect(placedCount(layout)).toBe(placedCount(baseLayout));
  });
});

describe("placement checks", () => {
  test("occupancy marks fixed buildings, locked land and items", () => {
    const occupancy = occupancyOf(baseInput, baseLayout);
    for (const fixed of baseInput.fixed) {
      expect(occupancy[fixed.y * baseInput.W + fixed.x]).toBe(BLOCKED);
    }
    expect(occupancy[baseInput.terrain.indexOf(0)]).toBe(BLOCKED);
    expect(occupancy[baseLayout.py[0] * baseInput.W + baseLayout.px[0]]).toBe(
      0
    );
    expect(occupancy).toContain(FREE);
  });

  test("an item does not fit on another one, but fits where it stands", () => {
    const withAll = occupancyOf(baseInput, baseLayout);
    const without = occupancyOf(baseInput, baseLayout, 0);
    const [x, y, rot] = [baseLayout.px[0], baseLayout.py[0], baseLayout.rot[0]];
    expect(canPlaceAt(baseInput, withAll, 0, x, y, rot)).toBe(false);
    expect(canPlaceAt(baseInput, without, 0, x, y, rot)).toBe(true);
    expect(
      canPlaceAt(baseInput, without, 0, baseLayout.px[1], baseLayout.py[1], 0)
    ).toBe(false);
  });

  test("an item does not fit on the wrong terrain or a fixed building", () => {
    const empty = occupancyOf(baseInput, { ...baseLayout, placed: [] });
    const land = baseInput.items.findIndex((item) => !item.water);
    const water = baseInput.terrain.indexOf(WATER);
    if (water !== -1) {
      expect(
        canPlaceAt(
          baseInput,
          empty,
          land,
          water % baseInput.W,
          Math.floor(water / baseInput.W),
          0
        )
      ).toBe(false);
    }
    for (const fixed of baseInput.fixed) {
      expect(canPlaceAt(baseInput, empty, land, fixed.x, fixed.y, 0)).toBe(
        false
      );
    }
    expect(canPlaceAt(baseInput, empty, land, -1, 0, 0)).toBe(false);
  });
});

describe("edits", () => {
  test("stash, then place at the first free spot", () => {
    const stashed = stashItem(baseLayout, 0);
    expect(stashed.placed[0]).toBe(0);
    expect(baseLayout.placed[0]).toBe(1);
    const placed = placeFirstFit(baseInput, stashed, 0);
    expect(placed?.placed[0]).toBe(1);
    expect(placed && layoutProblem(baseInput, placed)).toBeNull();
  });

  test("moving onto another building is refused; back home is fine", () => {
    expect(
      moveItem(
        baseInput,
        baseLayout,
        0,
        baseLayout.px[1],
        baseLayout.py[1],
        baseLayout.rot[0]
      )
    ).toBeNull();
    const moved = moveItem(
      baseInput,
      baseLayout,
      0,
      baseLayout.px[0],
      baseLayout.py[0],
      baseLayout.rot[0]
    );
    expect(moved).toEqual(baseLayout);
  });

  test("rotation needs room and a non-square footprint", () => {
    const index = baseInput.items.findIndex((item) => item.w !== item.h);
    const alone = stashItem(
      { ...baseLayout, placed: baseLayout.placed.map(() => 0) },
      index
    );
    const placed = placeFirstFit(baseInput, alone, index);
    if (!placed) {
      throw new Error("Nothing fits");
    }
    const rotated = rotateItem(baseInput, placed, index);
    expect(rotated?.rot[index]).toBe(placed.rot[index] ? 0 : 1);
    const square = baseInput.items.findIndex((item) => item.w === item.h);
    if (square !== -1) {
      expect(rotateItem(baseInput, baseLayout, square)).toBeNull();
    }
    const [w, h] = itemDims(baseInput.items[index], placed.rot[index]);
    expect(w).not.toBe(h);
  });
});

describe("unprojectPoint", () => {
  for (const iso of [false, true]) {
    test(`inverts projectRect (${iso ? "isometric" : "flat"})`, () => {
      const corners = projectRect(7, 11, 3, 2, 40, 1, iso);
      const expected = [
        [7, 11],
        [10, 11],
        [10, 13],
        [7, 13],
      ];
      for (const [index, [sx, sy]] of corners.entries()) {
        const [x, y] = unprojectPoint(sx, sy, 40, 1, iso);
        expect(x).toBeCloseTo(expected[index][0], 6);
        expect(y).toBeCloseTo(expected[index][1], 6);
      }
    });
  }
});
