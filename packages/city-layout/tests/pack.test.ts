import { describe, expect, test } from "bun:test";

import sampleSetup from "../fixtures/sample-setup.json" with { type: "json" };
import { createEngine } from "../src/engine.ts";
import {
  FLAG_CULTURE,
  FLAG_PRODUCER,
  ITEM_F,
  ITEM_U,
  STATIC_F,
  packLayout,
  packPosition,
  packProblem,
  unpackLayout,
} from "../src/gpu/pack.ts";
import { buildInput } from "../src/input.ts";
import type { Layout } from "../src/input.ts";
import { staticSources } from "../src/scoring.ts";
import { parseState } from "../src/setup.ts";

const sampleInput = () => {
  const parsed = parseState(sampleSetup);
  if (!parsed.ok || parsed.state.cities.Capital === undefined) {
    throw new Error("The sample setup does not load");
  }
  return buildInput("Capital", parsed.state.cities.Capital, parsed.state.opts);
};

describe("GPU packing", () => {
  test("positions round-trip", () => {
    const layout: Layout = {
      placed: [1, 0, 1],
      px: [0, 17, 4095],
      py: [4095, 3, 0],
      rot: [1, 0, 0],
    };
    expect(unpackLayout(packLayout(layout))).toEqual(layout);
    expect(packPosition(4095, 4095, 1, 1)).toBeGreaterThan(0);
  });

  test("the problem tables follow the documented layout", () => {
    const input = sampleInput();
    const start = createEngine(input).initial();
    const { counts, floats, ints } = packProblem(input, start);
    const { count, W, H } = counts;
    expect(count).toBe(input.items.length);
    expect(counts.words).toBe(Math.ceil((W * H) / 32));
    expect(counts.staticCount).toBe(staticSources(input).length);
    expect(ints.length).toBe(
      count * ITEM_U +
        W * H +
        counts.cultureCount +
        counts.producerCount +
        counts.movableCount +
        count
    );
    expect(floats.length).toBe(count * ITEM_F + counts.staticCount * STATIC_F);

    for (const [index, item] of input.items.entries()) {
      expect(ints[index * ITEM_U]).toBe(item.w);
      expect(ints[index * ITEM_U + 1]).toBe(item.h);
      const flags = ints[index * ITEM_U + 4];
      // oxlint-disable-next-line no-bitwise -- flags are bits
      expect(Boolean(flags & FLAG_PRODUCER)).toBe(item.K > 0 && item.M > 0);
      // oxlint-disable-next-line no-bitwise -- flags are bits
      expect(Boolean(flags & FLAG_CULTURE)).toBe(
        item.culture !== null && item.culture[1] > 0
      );
      expect(floats[index * ITEM_F]).toBeCloseTo(item.K, 5);
      expect(floats[index * ITEM_F + 1]).toBe(item.M);
    }
  });

  test("terrain hides fixed buildings", () => {
    const input = sampleInput();
    const { ints } = packProblem(input, createEngine(input).initial());
    const terrainOff = input.items.length * ITEM_U;
    for (const fixed of input.fixed) {
      if (
        fixed.x >= 0 &&
        fixed.y >= 0 &&
        fixed.x < input.W &&
        fixed.y < input.H
      ) {
        expect(ints[terrainOff + fixed.y * input.W + fixed.x]).toBe(0);
      }
    }
  });

  test("honoured pins are not movable", () => {
    const input = sampleInput();
    const start = createEngine(input).initial();
    input.items[0].lock = [start.px[0], start.py[0], start.rot[0]];
    const { counts } = packProblem(input, start);
    expect(counts.movableCount).toBe(input.items.length - 1);
  });
});
