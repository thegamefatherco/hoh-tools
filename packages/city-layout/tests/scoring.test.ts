import { describe, expect, test } from "bun:test";

import golden from "../fixtures/golden.json" with { type: "json" };
import type { EngineInput, EngineItem, Layout } from "../src/input.ts";
import { buildInput } from "../src/input.ts";
import {
  effectiveHappiness,
  evaluateLayout,
  scoreLayout,
  tierOf,
} from "../src/scoring.ts";
import { defaultState } from "../src/setup.ts";

const PREFIX = "building.Building_";
const SCORE_DIGITS = 7;
const K_DIGITS = 11;

describe("effective happiness", () => {
  const { M, cases } = golden.effectiveHappiness;
  for (const { H, tier, tiered, linear } of cases) {
    test(`H = ${H}`, () => {
      expect(tierOf(H, M)).toBe(tier);
      expect(effectiveHappiness(H, M, true)).toBe(tiered);
      expect(effectiveHappiness(H, M, false)).toBe(linear);
    });
  }
});

const item = (
  w: number,
  h: number,
  overrides: Partial<EngineItem> = {}
): EngineItem => ({
  K: 1,
  M: 0,
  buildingId: "test",
  culture: null,
  h,
  index: 0,
  lock: null,
  row: 0,
  terms: [],
  w,
  water: false,
  ...overrides,
});

const syntheticInput = (
  W: number,
  H: number,
  items: EngineItem[]
): EngineInput => ({
  H,
  W,
  areas: [],
  fixed: [],
  items,
  norm: {},
  opts: {
    areaInside: false,
    rotate: false,
    seed: 1,
    tiered: true,
    timeMs: 1000,
  },
  terrain: Array.from({ length: W * H }, () => 1),
  totalW: 1,
  x0: 0,
  y0: 0,
});

describe("culture reach", () => {
  const { grid, site, homeSize, cases } = golden.cultureReach;
  const input = syntheticInput(grid.W, grid.H, [
    item(site.w, site.h, { culture: [site.range, site.points] }),
    item(homeSize.w, homeSize.h, { M: 4900 }),
  ]);
  for (const { home, happiness } of cases) {
    test(`home at (${home.x}, ${home.y})`, () => {
      const layout: Layout = {
        placed: [1, 1],
        px: [site.x, home.x],
        py: [site.y, home.y],
        rot: [0, 0],
      };
      expect(evaluateLayout(input, layout)[1]).toBe(happiness);
    });
  }

  test("brute-force Chebyshev distance agrees with the rectangle overlap", () => {
    const { range } = site;
    for (let y = 0; y <= grid.H - homeSize.h; y += 1) {
      for (let x = 0; x <= grid.W - homeSize.w; x += 1) {
        let reached = false;
        for (let sy = site.y; sy < site.y + site.h; sy += 1) {
          for (let sx = site.x; sx < site.x + site.w; sx += 1) {
            for (let hy = y; hy < y + homeSize.h; hy += 1) {
              for (let hx = x; hx < x + homeSize.w; hx += 1) {
                if (Math.max(Math.abs(hx - sx), Math.abs(hy - sy)) <= range) {
                  reached = true;
                }
              }
            }
          }
        }
        const layout: Layout = {
          placed: [1, 1],
          px: [site.x, x],
          py: [site.y, y],
          rot: [0, 0],
        };
        expect(evaluateLayout(input, layout)[1]).toBe(
          reached ? site.points : 0
        );
      }
    }
  });
});

describe("scoring", () => {
  const { scoring } = golden;
  const opts = { ...defaultState().opts, model: "tiered" as const };
  const setup = {
    inv: scoring.state.inv,
    result: null,
    unlocked: scoring.state.unlocked,
    weights: scoring.state.weights,
  };
  const input = buildInput(scoring.state.city, setup, opts);

  test("grid origin", () => {
    expect({ H: input.H, W: input.W, x0: input.x0, y0: input.y0 }).toEqual(
      scoring.gridOrigin
    );
  });

  test("normalisation and weights", () => {
    expect(input.totalW).toBe(scoring.totalW);
    expect(input.norm).toEqual(scoring.norm);
    for (const [index, expected] of scoring.items.entries()) {
      expect(`${PREFIX}${input.items[index].buildingId}`).toBe(expected.id);
      expect(input.items[index].K).toBeCloseTo(expected.K, K_DIGITS);
    }
  });

  test("happiness and score of a fixed layout", () => {
    const layout: Layout = {
      placed: scoring.items.map(() => 1),
      px: scoring.items.map((entry) => entry.gameX - input.x0),
      py: scoring.items.map((entry) => entry.gameY - input.y0),
      rot: scoring.items.map(() => 0),
    };
    expect(evaluateLayout(input, layout)).toEqual(
      scoring.items.map((entry) => entry.happiness)
    );
    expect(scoreLayout(input, layout)).toBeCloseTo(scoring.score, SCORE_DIGITS);
  });
});
