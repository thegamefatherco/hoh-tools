import { LAND, WATER } from "./geometry.ts";
import type { EngineInput, Layout } from "./input.ts";
import { signatureOf, toLocalLayout } from "./input.ts";
import { itemDims } from "./scoring.ts";
import type { StoredResult } from "./setup.ts";
import { fixedCells, layoutProblem } from "./validate.ts";

/**
 * Hand edits of a layout (edit mode): occupancy, placement checks, and moves that return a
 * new layout. Coordinates are local grid coordinates; nothing here mutates its arguments.
 */

/** A free cell in an occupancy grid; item cells hold the item index. */
export const FREE = -1;
/** Locked terrain or a fixed building. */
export const BLOCKED = -2;

type GridInput = Pick<EngineInput, "fixed" | "H" | "items" | "terrain" | "W">;

export const emptyLayout = (count: number): Layout => ({
  placed: Array.from({ length: count }, () => 0),
  px: Array.from({ length: count }, () => 0),
  py: Array.from({ length: count }, () => 0),
  rot: Array.from({ length: count }, () => 0),
});

export const copyLayout = (layout: Layout): Layout => ({
  placed: [...layout.placed],
  px: [...layout.px],
  py: [...layout.py],
  rot: [...layout.rot],
});

const isInside = (input: GridInput, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < input.W && y < input.H;

const mark = (
  input: GridInput,
  occupancy: Int16Array,
  index: number,
  x: number,
  y: number,
  rot: number
): void => {
  const [w, h] = itemDims(input.items[index], rot);
  for (let yy = y; yy < y + h; yy += 1) {
    for (let xx = x; xx < x + w; xx += 1) {
      if (isInside(input, xx, yy)) {
        occupancy[yy * input.W + xx] = index;
      }
    }
  }
};

/** Who holds each cell: FREE, BLOCKED or an item index. Item `except` is left out. */
export const occupancyOf = (
  input: GridInput,
  layout: Layout,
  except = -1
): Int16Array => {
  const occupancy = new Int16Array(input.W * input.H);
  for (let cell = 0; cell < occupancy.length; cell += 1) {
    occupancy[cell] = input.terrain[cell] ? FREE : BLOCKED;
  }
  for (const cell of fixedCells(input)) {
    occupancy[cell] = BLOCKED;
  }
  for (let index = 0; index < input.items.length; index += 1) {
    if (index !== except && layout.placed[index]) {
      mark(
        input,
        occupancy,
        index,
        layout.px[index],
        layout.py[index],
        layout.rot[index]
      );
    }
  }
  return occupancy;
};

/** Whether item `index` fits at (x, y, rot): inside the grid, on its terrain, on free cells. */
export const canPlaceAt = (
  input: GridInput,
  occupancy: Int16Array,
  index: number,
  x: number,
  y: number,
  rot: number
): boolean => {
  const item = input.items[index];
  const [w, h] = itemDims(item, rot);
  if (x < 0 || y < 0 || x + w > input.W || y + h > input.H) {
    return false;
  }
  const need = item.water ? WATER : LAND;
  for (let yy = y; yy < y + h; yy += 1) {
    for (let xx = x; xx < x + w; xx += 1) {
      const cell = yy * input.W + xx;
      if (occupancy[cell] !== FREE || input.terrain[cell] !== need) {
        return false;
      }
    }
  }
  return true;
};

const withPlacement = (
  layout: Layout,
  index: number,
  x: number,
  y: number,
  rot: number
): Layout => {
  const next = copyLayout(layout);
  next.placed[index] = 1;
  next.px[index] = x;
  next.py[index] = y;
  next.rot[index] = rot;
  return next;
};

/** Whether every valid pin sits exactly where it is pinned. */
const pinsHonoured = (input: EngineInput, layout: Layout): boolean =>
  input.items.every((item, index) => {
    if (!item.lock) {
      return true;
    }
    const [x, y, rot] = item.lock;
    return (
      Boolean(layout.placed[index]) &&
      layout.px[index] === x &&
      layout.py[index] === y &&
      layout.rot[index] === rot
    );
  });

/**
 * The stored result fitted to the current building list and expansions: pins first, then
 * every old position that is still valid, matched by building id in order. Buildings left
 * over (new ones, or ones that no longer fit) are unplaced: they wait in the inventory.
 */
export const reconcileLayout = (
  input: EngineInput,
  result: StoredResult | null
): Layout => {
  if (result && result.sig === signatureOf(input)) {
    const local = toLocalLayout(result, input);
    if (layoutProblem(input, local) === null && pinsHonoured(input, local)) {
      return local;
    }
  }
  const layout = emptyLayout(input.items.length);
  const occupancy = occupancyOf(input, layout);
  const put = (index: number, x: number, y: number, rot: number): boolean => {
    if (!canPlaceAt(input, occupancy, index, x, y, rot)) {
      return false;
    }
    layout.placed[index] = 1;
    layout.px[index] = x;
    layout.py[index] = y;
    layout.rot[index] = rot;
    mark(input, occupancy, index, x, y, rot);
    return true;
  };
  for (const [index, { lock }] of input.items.entries()) {
    if (lock) {
      put(index, lock[0], lock[1], lock[2] || 0);
    }
  }
  if (result === null) {
    return layout;
  }
  const queues = new Map<string, number[]>();
  for (const [old, id] of (result.sig ? result.sig.split("|") : []).entries()) {
    if (result.placed[old]) {
      const queue = queues.get(id) ?? [];
      queue.push(old);
      queues.set(id, queue);
    }
  }
  /** Next old position to try per building id. */
  const cursors = new Map<string, number>();
  for (const [index, item] of input.items.entries()) {
    const queue = queues.get(item.buildingId) ?? [];
    let cursor = cursors.get(item.buildingId) ?? 0;
    while (!layout.placed[index] && cursor < queue.length) {
      const old = queue[cursor];
      cursor += 1;
      put(
        index,
        result.px[old] - input.x0,
        result.py[old] - input.y0,
        result.rot[old] || 0
      );
    }
    cursors.set(item.buildingId, cursor);
  }
  return layout;
};

/** Item `index` at (x, y, rot), or null when it does not fit there. */
export const moveItem = (
  input: GridInput,
  layout: Layout,
  index: number,
  x: number,
  y: number,
  rot: number
): Layout | null =>
  canPlaceAt(input, occupancyOf(input, layout, index), index, x, y, rot)
    ? withPlacement(layout, index, x, y, rot)
    : null;

/**
 * Item `index` turned a quarter, keeping its corner or else its centre; null when it is not
 * placed, is square, or has no room to turn.
 */
export const rotateItem = (
  input: GridInput,
  layout: Layout,
  index: number
): Layout | null => {
  const item = input.items[index];
  if (!layout.placed[index] || item.w === item.h) {
    return null;
  }
  const rot = layout.rot[index] ? 0 : 1;
  const [w, h] = itemDims(item, layout.rot[index]);
  const x = layout.px[index];
  const y = layout.py[index];
  const shift = (w - h) / 2;
  const candidates: [number, number][] = [
    [x, y],
    [x + Math.floor(shift), y - Math.floor(shift)],
    [x + Math.ceil(shift), y - Math.ceil(shift)],
  ];
  const occupancy = occupancyOf(input, layout, index);
  for (const [cx, cy] of candidates) {
    if (canPlaceAt(input, occupancy, index, cx, cy, rot)) {
      return withPlacement(layout, index, cx, cy, rot);
    }
  }
  return null;
};

/** Item `index` taken off the map, into the inventory. */
export const stashItem = (layout: Layout, index: number): Layout => {
  const next = copyLayout(layout);
  next.placed[index] = 0;
  return next;
};

/**
 * Item `index` at the first free spot, scanning from the top of the map (high y) down, in its
 * current orientation first; null when it fits nowhere.
 */
export const placeFirstFit = (
  input: GridInput,
  layout: Layout,
  index: number
): Layout | null => {
  const item = input.items[index];
  const occupancy = occupancyOf(input, layout, index);
  const first = layout.rot[index] ? 1 : 0;
  const rotations = item.w === item.h ? [first] : [first, 1 - first];
  for (const rot of rotations) {
    for (let y = input.H - 1; y >= 0; y -= 1) {
      for (let x = 0; x < input.W; x += 1) {
        if (canPlaceAt(input, occupancy, index, x, y, rot)) {
          return withPlacement(layout, index, x, y, rot);
        }
      }
    }
  }
  return null;
};
