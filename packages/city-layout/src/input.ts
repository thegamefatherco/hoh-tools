import {
  buildingById,
  cityById,
  cultureOf,
  defaultWeight,
  termsOf,
} from "./data.ts";
import type { Term } from "./data.ts";
import { cityGrid, unlockedSet } from "./geometry.ts";
import type { CityGeometry, CultureArea, FixedBuilding } from "./geometry.ts";
import type { CitySetup, Options, StoredResult } from "./setup.ts";

/** One building instance to place. Coordinates are local. */
export interface EngineItem {
  buildingId: string;
  /** Culture given [range, points], or null. */
  culture: [number, number] | null;
  h: number;
  /** Instance number within its inventory row. */
  index: number;
  /** Objective weight per point of effective happiness (weighted, normalised). */
  K: number;
  /** Pinned position [x, y, rot], or null. */
  lock: [number, number, number] | null;
  /** Max happiness (0 when the building has no happiness effect). */
  M: number;
  /** Inventory row it came from. */
  row: number;
  terms: Term[];
  w: number;
  water: boolean;
}

export interface EngineOptions {
  areaInside: boolean;
  /** Stop after this many iterations (tests); the time budget still applies. */
  maxIterations?: number;
  rotate: boolean;
  seed: number;
  tiered: boolean;
  timeMs: number;
}

/** A layout in local coordinates; one entry per item. */
export interface Layout {
  placed: number[];
  px: number[];
  py: number[];
  rot: number[];
}

export interface EngineInput extends CityGeometry {
  areas: CultureArea[];
  fixed: FixedBuilding[];
  /** Warm start ("Continue"): positions to try first. */
  init?: Layout;
  items: EngineItem[];
  /** Max achievable bonus per category: Σ k·M. */
  norm: Record<string, number>;
  opts: EngineOptions;
  terrain: number[];
  totalW: number;
}

const MS_PER_SECOND = 1000;
const DEFAULT_SEED = 7;

export const weightOf = (
  weights: Readonly<Record<string, number>>,
  category: string
): number => weights[category] ?? defaultWeight(category);

/** Each inventory row becomes `qty` items; item n takes the row's pin n (§4.6). */
const expandInventory = (
  setup: CitySetup,
  geometry: Pick<CityGeometry, "x0" | "y0">
): EngineItem[] => {
  const items: EngineItem[] = [];
  for (const [row, entry] of setup.inv.entries()) {
    const building = buildingById(entry.id);
    if (building === undefined) {
      continue;
    }
    const quantity = Math.max(0, Math.trunc(entry.qty));
    for (let index = 0; index < quantity; index += 1) {
      const pin = entry.locks?.[index];
      items.push({
        buildingId: building.id,
        culture: entry.cul ?? cultureOf(building),
        h: building.h,
        index,
        K: 0,
        lock: pin
          ? [pin[0] - geometry.x0, pin[1] - geometry.y0, pin[2] || 0]
          : null,
        M: building.m ?? 0,
        row,
        terms: termsOf(building),
        w: building.w,
        water: building.wa === 1,
      });
    }
  }
  return items;
};

/** Sets each item's K and returns the normalisation and total weight (§5). */
const weighItems = (
  items: EngineItem[],
  weights: Readonly<Record<string, number>>
): { norm: Record<string, number>; totalW: number } => {
  const norm: Record<string, number> = {};
  for (const item of items) {
    for (const term of item.terms) {
      norm[term.category] = (norm[term.category] ?? 0) + term.k * item.M;
    }
  }
  let totalW = 0;
  for (const category of Object.keys(norm)) {
    totalW += Math.max(0, weightOf(weights, category));
  }
  for (const item of items) {
    let K = 0;
    for (const term of item.terms) {
      const weight = weightOf(weights, term.category);
      const max = norm[term.category] ?? 0;
      if (weight > 0 && max > 0) {
        K += (weight * term.k) / max;
      }
    }
    item.K = K;
  }
  return { norm, totalW: totalW || 1 };
};

/** Turns a city setup into the optimizer's input. */
export const buildInput = (
  cityId: string,
  setup: CitySetup,
  options: Options,
  seed = DEFAULT_SEED
): EngineInput => {
  const city = cityById(cityId);
  if (city === undefined) {
    throw new Error(`Unknown city ${cityId}`);
  }
  const grid = cityGrid(city, unlockedSet(city, setup.unlocked));
  const items = expandInventory(setup, grid.geometry);
  const { norm, totalW } = weighItems(items, setup.weights);
  return {
    ...grid.geometry,
    areas: grid.areas,
    fixed: grid.fixed,
    items,
    norm,
    opts: {
      areaInside: options.areaRule === "inside",
      rotate: options.rotate === 1,
      seed,
      tiered: options.model !== "linear",
      timeMs: options.seconds * MS_PER_SECOND,
    },
    terrain: grid.terrain,
    totalW,
  };
};

/** Item building ids joined by "|": a stored result is valid only for the same list. */
export const signatureOf = (input: Pick<EngineInput, "items">): string =>
  input.items.map((item) => item.buildingId).join("|");

export const toLocalLayout = (
  result: StoredResult,
  geometry: Pick<CityGeometry, "x0" | "y0">
): Layout => ({
  placed: [...result.placed],
  px: result.px.map((x) => x - geometry.x0),
  py: result.py.map((y) => y - geometry.y0),
  rot: [...result.rot],
});

export const toStoredResult = (
  layout: Layout,
  input: Pick<EngineInput, "items" | "x0" | "y0">
): StoredResult => ({
  placed: [...layout.placed],
  px: layout.px.map((x) => x + input.x0),
  py: layout.py.map((y) => y + input.y0),
  rot: [...layout.rot],
  sig: signatureOf(input),
});

/** Free land and water tiles (unlocked minus fixed footprints) and what the items need. */
export const spaceSummary = (
  input: EngineInput
): { land: number; needLand: number; needWater: number; water: number } => {
  const blocked = new Set<number>();
  for (const fixed of input.fixed) {
    for (let { y } = fixed; y < fixed.y + fixed.h; y += 1) {
      for (let { x } = fixed; x < fixed.x + fixed.w; x += 1) {
        blocked.add(y * input.W + x);
      }
    }
  }
  let land = 0;
  let water = 0;
  for (const [cell, value] of input.terrain.entries()) {
    if (!blocked.has(cell)) {
      if (value === 1) {
        land += 1;
      } else if (value === 2) {
        water += 1;
      }
    }
  }
  let needLand = 0;
  let needWater = 0;
  for (const item of input.items) {
    if (item.water) {
      needWater += item.w * item.h;
    } else {
      needLand += item.w * item.h;
    }
  }
  return { land, needLand, needWater, water };
};
