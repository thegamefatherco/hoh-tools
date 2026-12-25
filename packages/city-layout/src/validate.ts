import { LAND, WATER } from "./geometry.ts";
import type { EngineInput, Layout } from "./input.ts";
import { itemDims } from "./scoring.ts";

/** Cells covered by fixed buildings. */
export const fixedCells = (
  input: Pick<EngineInput, "fixed" | "H" | "W">
): Set<number> => {
  const cells = new Set<number>();
  for (const fixed of input.fixed) {
    for (let { y } = fixed; y < fixed.y + fixed.h; y += 1) {
      for (let { x } = fixed; x < fixed.x + fixed.w; x += 1) {
        if (x >= 0 && y >= 0 && x < input.W && y < input.H) {
          cells.add(y * input.W + x);
        }
      }
    }
  }
  return cells;
};

/**
 * Why a layout breaks the placement rules (§9.2), or null when it is valid: every placed
 * item inside the grid, on its terrain, clear of fixed buildings and of other items.
 */
export const layoutProblem = (
  input: EngineInput,
  layout: Layout
): string | null => {
  const count = input.items.length;
  if (
    layout.placed.length !== count ||
    layout.px.length !== count ||
    layout.py.length !== count ||
    layout.rot.length !== count
  ) {
    return "the layout does not match the item list";
  }
  const blocked = fixedCells(input);
  const occupied = new Set<number>();
  for (const [index, item] of input.items.entries()) {
    if (!layout.placed[index]) {
      continue;
    }
    const [w, h] = itemDims(item, layout.rot[index]);
    const x0 = layout.px[index];
    const y0 = layout.py[index];
    if (x0 < 0 || y0 < 0 || x0 + w > input.W || y0 + h > input.H) {
      return `item ${index} is outside the grid`;
    }
    const need = item.water ? WATER : LAND;
    for (let y = y0; y < y0 + h; y += 1) {
      for (let x = x0; x < x0 + w; x += 1) {
        const cell = y * input.W + x;
        if (input.terrain[cell] !== need) {
          return `item ${index} is on the wrong terrain`;
        }
        if (blocked.has(cell)) {
          return `item ${index} covers a fixed building`;
        }
        if (occupied.has(cell)) {
          return `item ${index} overlaps another item`;
        }
        occupied.add(cell);
      }
    }
  }
  return null;
};

export const isValidLayout = (input: EngineInput, layout: Layout): boolean =>
  layoutProblem(input, layout) === null;
