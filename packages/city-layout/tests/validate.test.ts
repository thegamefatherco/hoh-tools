import { describe, expect, test } from "bun:test";

import sampleSetup from "../fixtures/sample-setup.json" with { type: "json" };
import { createEngine } from "../src/engine.ts";
import { WATER } from "../src/geometry.ts";
import type { Layout } from "../src/input.ts";
import { buildInput } from "../src/input.ts";
import { parseState } from "../src/setup.ts";
import { layoutProblem } from "../src/validate.ts";

const sampleInput = () => {
  const parsed = parseState(sampleSetup);
  if (!parsed.ok || parsed.state.cities.Capital === undefined) {
    throw new Error("The sample setup does not load");
  }
  return buildInput("Capital", parsed.state.cities.Capital, parsed.state.opts);
};

const copy = (layout: Layout): Layout => ({
  placed: [...layout.placed],
  px: [...layout.px],
  py: [...layout.py],
  rot: [...layout.rot],
});

describe("layout validation", () => {
  const input = sampleInput();
  const start = createEngine(input).initial();

  test("the engine's starting layout is valid", () => {
    expect(layoutProblem(input, start)).toBeNull();
  });

  test("rejects overlaps", () => {
    const layout = copy(start);
    const [x] = layout.px;
    const [y] = layout.py;
    layout.px[1] = x;
    layout.py[1] = y;
    expect(layoutProblem(input, layout)).toContain("overlaps");
  });

  test("rejects items outside the grid", () => {
    const layout = copy(start);
    layout.px[0] = input.W;
    expect(layoutProblem(input, layout)).toContain("outside");
  });

  test("rejects the wrong terrain", () => {
    const layout = copy(start);
    const land = input.items.findIndex((item) => !item.water);
    const water = input.terrain.indexOf(WATER);
    const blocked = input.terrain.indexOf(0);
    const cell = water === -1 ? blocked : water;
    layout.px[land] = cell % input.W;
    layout.py[land] = Math.floor(cell / input.W);
    expect(layoutProblem(input, layout)).toMatch(/terrain|outside|fixed/u);
  });

  test("rejects fixed-building collisions", () => {
    const [fixed] = input.fixed;
    if (fixed === undefined) {
      return;
    }
    const layout = copy(start);
    const others = layout.placed.map(() => 0);
    others[0] = 1;
    layout.placed = others;
    layout.px[0] = fixed.x;
    layout.py[0] = fixed.y;
    expect(layoutProblem(input, layout)).not.toBeNull();
  });

  test("rejects a layout for another item list", () => {
    expect(
      layoutProblem(input, { placed: [1], px: [0], py: [0], rot: [0] })
    ).toContain("item list");
  });
});
