import { describe, expect, test } from "bun:test";

import sampleSetup from "../fixtures/sample-setup.json" with { type: "json" };
import { createEngine } from "../src/engine.ts";
import { WATER } from "../src/geometry.ts";
import type { EngineInput, Layout } from "../src/input.ts";
import { buildInput } from "../src/input.ts";
import { evaluateLayout, itemDims, scoreLayout } from "../src/scoring.ts";
import { parseState } from "../src/setup.ts";
import type { CitySetup, Options } from "../src/setup.ts";

const SEARCH_MS = 1500;
const SCORE_DIGITS = 9;

const loadSample = (): { options: Options; setup: CitySetup } => {
  const parsed = parseState(sampleSetup);
  if (!parsed.ok) {
    throw new Error(parsed.error);
  }
  const setup = parsed.state.cities.Capital;
  if (setup === undefined) {
    throw new Error("The sample setup has no Capital");
  }
  return { options: parsed.state.opts, setup };
};

/** Checks the placement rules of §9.2; returns the occupied cells. */
const checkInvariants = (input: EngineInput, layout: Layout): void => {
  const occupied = new Map<number, number>();
  const fixedCells = new Set<number>();
  for (const fixed of input.fixed) {
    for (let { y } = fixed; y < fixed.y + fixed.h; y += 1) {
      for (let { x } = fixed; x < fixed.x + fixed.w; x += 1) {
        fixedCells.add(y * input.W + x);
      }
    }
  }
  for (const [index, item] of input.items.entries()) {
    if (!layout.placed[index]) {
      continue;
    }
    const [w, h] = itemDims(item, layout.rot[index]);
    const need = item.water ? WATER : 1;
    for (let y = layout.py[index]; y < layout.py[index] + h; y += 1) {
      for (let x = layout.px[index]; x < layout.px[index] + w; x += 1) {
        expect(x >= 0 && y >= 0 && x < input.W && y < input.H).toBe(true);
        const cell = y * input.W + x;
        expect(occupied.has(cell)).toBe(false);
        expect(fixedCells.has(cell)).toBe(false);
        expect(input.terrain[cell]).toBe(need);
        occupied.set(cell, index);
      }
    }
  }
};

describe("optimizer", () => {
  test("sample setup: valid layout, incremental sums match the evaluator", () => {
    const { options, setup } = loadSample();
    const input = buildInput("Capital", setup, options, 42);
    input.opts.timeMs = SEARCH_MS;
    const engine = createEngine(input);
    const layout = engine.run();

    checkInvariants(input, layout);
    expect(layout.placed.every(Boolean)).toBe(true);

    const state = engine.state();
    const happiness = evaluateLayout(input, layout);
    for (const [index, item] of input.items.entries()) {
      if (item.K > 0 && item.M > 0) {
        expect(state.happiness[index]).toBe(happiness[index]);
      }
    }
    expect(state.score).toBeCloseTo(scoreLayout(input, layout), SCORE_DIGITS);
    expect(scoreLayout(input, layout)).toBeGreaterThan(0);
  });

  test("rotation and a tight map: incremental happiness matches the evaluator", () => {
    const { options, setup } = loadSample();
    const tight = { ...setup, unlocked: setup.unlocked.slice(0, -8) };
    const input = buildInput("Capital", tight, { ...options, rotate: 1 }, 5);
    input.opts.timeMs = SEARCH_MS;
    input.opts.maxIterations = 20_000;
    const engine = createEngine(input, { now: () => 0 });
    const layout = engine.run();

    checkInvariants(input, layout);
    const state = engine.state();
    const happiness = evaluateLayout(input, layout);
    for (const [index, item] of input.items.entries()) {
      if (item.K > 0 && item.M > 0) {
        expect(state.happiness[index]).toBe(happiness[index]);
      }
    }
    expect(state.score).toBeCloseTo(scoreLayout(input, layout), SCORE_DIGITS);
  });

  test("pins stay where they are; invalid pins become movable", () => {
    const { options, setup } = loadSample();
    const pinned: CitySetup = {
      ...setup,
      inv: setup.inv.map((row, index) => {
        if (index === 1) {
          // Home Average: pin the first one on the starting block, the second off the map.
          return {
            ...row,
            locks: [
              [39, 39, 0],
              [0, 0, 0],
            ],
          };
        }
        return row;
      }),
    };
    const input = buildInput("Capital", pinned, options, 3);
    input.opts.timeMs = 500;
    const layout = createEngine(input).run();
    checkInvariants(input, layout);
    const homes = input.items
      .map((item, index) => ({ index, item }))
      .filter(({ item }) => item.row === 1);
    const [first, second] = homes;
    expect(first.item.lock).not.toBeNull();
    expect(layout.px[first.index] + input.x0).toBe(39);
    expect(layout.py[first.index] + input.y0).toBe(39);
    expect(layout.placed[second.index]).toBe(1);
  });

  test("progress and best callbacks fire", () => {
    const { options, setup } = loadSample();
    const input = buildInput("Capital", setup, options, 9);
    input.opts.timeMs = 1700;
    const fractions: number[] = [];
    let bests = 0;
    createEngine(input).run({
      onBest: () => {
        bests += 1;
      },
      onProgress: ({ fraction }) => {
        fractions.push(fraction);
      },
    });
    expect(fractions.length).toBeGreaterThan(2);
    expect(fractions.every((fraction) => fraction >= 0 && fraction < 1)).toBe(
      true
    );
    expect(bests).toBeGreaterThan(0);
  });

  test("warm start keeps a valid previous layout", () => {
    const { options, setup } = loadSample();
    const input = buildInput("Capital", setup, options, 5);
    input.opts.timeMs = 400;
    const first = createEngine(input).run();
    const warm = buildInput("Capital", setup, options, 6);
    warm.opts.timeMs = 400;
    warm.init = first;
    const second = createEngine(warm).run();
    checkInvariants(warm, second);
    expect(scoreLayout(warm, second)).toBeGreaterThanOrEqual(
      scoreLayout(input, first) - 1e-9
    );
  });

  test("warm start places stashed items and keeps pinned ones", () => {
    const { options, setup } = loadSample();
    const input = buildInput("Capital", setup, options, 5);
    const start = createEngine(input).initial();
    const homes = input.items
      .map((item, index) => ({ index, item }))
      .filter(({ item }) => item.row === 1);
    const [pinned, ...rest] = homes;
    const pin: [number, number, number] = [
      start.px[pinned.index] + input.x0,
      start.py[pinned.index] + input.y0,
      start.rot[pinned.index],
    ];
    const warm = buildInput(
      "Capital",
      {
        ...setup,
        inv: setup.inv.map((row, index) =>
          index === 1 ? { ...row, locks: [pin] } : row
        ),
      },
      options,
      6
    );
    warm.opts.timeMs = 400;
    const stashed = new Set(rest.slice(0, 5).map(({ index }) => index));
    warm.init = {
      ...start,
      placed: start.placed.map((flag, index) =>
        stashed.has(index) ? 0 : flag
      ),
    };
    const layout = createEngine(warm).run();
    checkInvariants(warm, layout);
    expect(layout.placed.every(Boolean)).toBe(true);
    expect(layout.px[pinned.index] + warm.x0).toBe(pin[0]);
    expect(layout.py[pinned.index] + warm.y0).toBe(pin[1]);
    expect(layout.rot[pinned.index]).toBe(pin[2]);
  });
});

/** A frozen clock: the schedule never moves, so only the iteration count matters. */
const frozen = (): number => 0;

describe("sliced search", () => {
  const ITERATIONS = 5000;

  const fixedInput = (): EngineInput => {
    const { options, setup } = loadSample();
    const input = buildInput("Capital", setup, options, 11);
    input.opts.timeMs = SEARCH_MS;
    input.opts.maxIterations = ITERATIONS;
    return input;
  };

  test("many small slices give the same layout as one run", () => {
    const whole = createEngine(fixedInput(), { now: frozen }).run();
    const search = createEngine(fixedInput(), { now: frozen }).start();
    let slices = 0;
    while (search.step(0)) {
      slices += 1;
    }
    expect(slices).toBeGreaterThan(1);
    expect(search.result()).toEqual(whole);
  });

  test("a finished search stays finished", () => {
    const search = createEngine(fixedInput(), { now: frozen }).start();
    while (search.step(Infinity)) {
      // Runs to the iteration limit.
    }
    expect(search.step(Infinity)).toBe(false);
  });

  test("the time budget ends the search", () => {
    const TICK_MS = 50;
    let clock = 0;
    const input = fixedInput();
    input.opts.maxIterations = undefined;
    const search = createEngine(input, {
      now: () => {
        clock += TICK_MS;
        return clock;
      },
    }).start();
    let slices = 0;
    while (search.step(TICK_MS * 2)) {
      slices += 1;
    }
    expect(slices).toBeGreaterThan(0);
    expect(clock).toBeGreaterThanOrEqual(SEARCH_MS);
  });

  test("initial is the starting layout and is valid", () => {
    const input = fixedInput();
    const layout = createEngine(input).initial();
    checkInvariants(input, layout);
    expect(layout.placed.some(Boolean)).toBe(true);
  });
});
