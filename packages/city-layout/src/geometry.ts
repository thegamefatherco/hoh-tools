import type { RawCity, RawExpansion } from "@hoh-tools/gamedata/city-layout";

import { buildingById, cultureOf } from "./data.ts";

export { rectsOverlap } from "./rect.ts";

/** Terrain cell values. */
export const NONE = 0;
export const LAND = 1;
export const WATER = 2;

/** The city's bounding box over all its expansions, in game coordinates. */
export interface CityGeometry {
  /** Height in tiles. */
  H: number;
  /** Width in tiles. */
  W: number;
  x0: number;
  y0: number;
}

export const cityGeometry = (city: RawCity): CityGeometry => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const expansion of city.exp) {
    minX = Math.min(minX, expansion.x);
    minY = Math.min(minY, expansion.y);
    maxX = Math.max(maxX, expansion.x + city.size);
    maxY = Math.max(maxY, expansion.y + city.size);
  }
  return { H: maxY - minY, W: maxX - minX, x0: minX, y0: minY };
};

/** Starting expansions plus the selected ones. */
export const unlockedSet = (
  city: RawCity,
  selected: readonly string[]
): Set<string> => new Set([...city.init, ...selected]);

/** A culture source or fixed building, in local coordinates. */
export interface FixedBuilding {
  buildingId: string;
  culture: [number, number] | null;
  h: number;
  w: number;
  x: number;
  y: number;
}

/** A city culture area, in local coordinates. */
export interface CultureArea {
  h: number;
  points: number;
  w: number;
  x: number;
  y: number;
}

export interface CityGrid {
  areas: CultureArea[];
  fixed: FixedBuilding[];
  geometry: CityGeometry;
  /** W×H cells, row-major: NONE (locked), LAND or WATER. */
  terrain: number[];
}

/** Terrain, fixed buildings and culture areas for the unlocked expansions (§3). */
export const cityGrid = (
  city: RawCity,
  unlocked: ReadonlySet<string>
): CityGrid => {
  const geometry = cityGeometry(city);
  const { W, H, x0, y0 } = geometry;
  const terrain: number[] = Array.from({ length: W * H }, () => NONE);
  const fixed: FixedBuilding[] = [];
  const { size } = city;
  for (const expansion of city.exp) {
    if (!unlocked.has(expansion.n)) {
      continue;
    }
    const value = expansion.w ? WATER : LAND;
    for (let { y } = expansion; y < expansion.y + size; y += 1) {
      for (let { x } = expansion; x < expansion.x + size; x += 1) {
        terrain[(y - y0) * W + (x - x0)] = value;
      }
    }
    const building = expansion.r ? buildingById(expansion.r[0]) : undefined;
    if (expansion.r && building) {
      fixed.push({
        buildingId: building.id,
        culture: cultureOf(building),
        h: building.h,
        w: building.w,
        x: expansion.r[1] - x0,
        y: expansion.r[2] - y0,
      });
    }
  }
  const areas = city.areas.map(([x, y, w, h, points]) => ({
    h,
    points,
    w,
    x: x - x0,
    y: y - y0,
  }));
  return { areas, fixed, geometry, terrain };
};

/** In-game expansion number: "Capital_12" -> "12". */
export const expansionNumber = (expansion: RawExpansion): string =>
  expansion.n.slice(expansion.n.lastIndexOf("_") + 1);

/** Isometric projection factors (cos 45°, and cos 45° × tan 30°). */
export const ISO_X = Math.SQRT1_2;
export const ISO_Y = 0.4082;

export type Point = [number, number];

/**
 * Display orientation: x to the right, y upwards, so the first expansion (max x, max y)
 * sits at the top-right. Returns screen points for the corners of a local rectangle.
 */
export const projectRect = (
  x: number,
  y: number,
  w: number,
  h: number,
  gridHeight: number,
  cell: number,
  isometric: boolean
): Point[] => {
  const origin = isometric ? gridHeight * cell * ISO_X : 0;
  const corners: Point[] = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  return corners.map(([cx, cy]) => {
    const u = cx;
    const v = gridHeight - cy;
    if (isometric) {
      return [origin + (u - v) * cell * ISO_X, (u + v) * cell * ISO_Y];
    }
    return [u * cell, v * cell];
  });
};

/** Pixel size of the projected grid. */
export const projectedSize = (
  geometry: Pick<CityGeometry, "H" | "W">,
  cell: number,
  isometric: boolean
): { height: number; width: number } => {
  if (isometric) {
    const span = geometry.W + geometry.H;
    return { height: span * cell * ISO_Y, width: span * cell * ISO_X };
  }
  return { height: geometry.H * cell, width: geometry.W * cell };
};

/**
 * The inverse of `projectRect` for one point: the local grid position (fractional) under a
 * screen point of the projected map.
 */
export const unprojectPoint = (
  sx: number,
  sy: number,
  gridHeight: number,
  cell: number,
  isometric: boolean
): Point => {
  if (isometric) {
    const origin = gridHeight * cell * ISO_X;
    const difference = (sx - origin) / (cell * ISO_X);
    const sum = sy / (cell * ISO_Y);
    const u = (difference + sum) / 2;
    const v = (sum - difference) / 2;
    return [u, gridHeight - v];
  }
  return [sx / cell, gridHeight - sy / cell];
};
