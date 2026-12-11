import type { EngineInput, Layout } from "./input.ts";
import { mulberry32 } from "./random.ts";
/**
 * Layout optimizer: greedy construction + simulated annealing with ruin-and-recreate (§6).
 * A port of the reference `engine.js`, with the same constants and move mix. All state is
 * kept incrementally (§6.1); a full re-evaluation per move would be far too slow.
 * Coordinates are local grid coordinates.
 */
import { rectsOverlap } from "./rect.ts";
import {
  effectiveHappiness,
  staticHappiness,
  staticSources,
  unplacedPenalty,
} from "./scoring.ts";

export interface Progress {
  /** Best true score so far. */
  best: number;
  current: number;
  /** Fraction of the time budget used, 0..1. */
  fraction: number;
  iterations: number;
  unplaced: number;
}

export interface RunCallbacks {
  /** The best layout so far, at most every 1.5 s. */
  onBest?: (layout: Layout) => void;
  /** About every 300 ms. */
  onProgress?: (progress: Progress) => void;
}

/** Engine internals exposed for tests (invariants against the evaluator). */
export interface EngineState {
  happiness: number[];
  /** Σ K·eff(H) − PEN·unplaced, from the incremental sums. */
  score: number;
}

/** A search that runs in slices, so a worker can rest between them. */
export interface Search {
  /** The best layout so far (the final one once `step` returned false). */
  result: () => Layout;
  /**
   * Runs for about `sliceMs`; returns true while there is time budget left. The time budget
   * is wall-clock, so pauses between slices count towards it.
   */
  step: (sliceMs: number) => boolean;
}

export interface Engine {
  canPlace: (item: number, x: number, y: number, rot: number) => boolean;
  /** The greedy starting layout (pins and warm start included) the search improves on. */
  initial: () => Layout;
  run: (callbacks?: RunCallbacks) => Layout;
  start: (callbacks?: RunCallbacks) => Search;
  state: () => EngineState;
}

/** What one kind of move did during a search (benchmarks). */
export interface OperatorStats {
  /** Moves the acceptance rule kept. */
  accepted: number;
  calls: number;
  /** Accepted moves that raised the shaped score. */
  improved: number;
  /** Wall time spent, including the acceptance test and any undo. */
  ms: number;
  /** Moves that produced a valid candidate layout. */
  valid: number;
  /** Work units spent (placement checks and evaluations). */
  work: number;
}

export interface EngineEnvironment {
  /** Milliseconds clock; tests pass a fake one. */
  now?: () => number;
  /** Filled with per-move statistics when given (benchmarks). */
  stats?: Record<string, OperatorStats>;
}

const FREE = -1;
const BLOCKED = -2;

const DEFAULT_LAMBDA = 0.25;
const LAMBDA_FLOOR = 0.01;
const PACKING_WEIGHT = 10;
const LOOSE_COMPACT_WEIGHT = 0.002;
const TIGHT_COMPACT_WEIGHT = 0.05;
const TIGHT_FREE_SHARE = 0.08;
const TIE_BREAK = 1e-9;
const BEST_LIN_WEIGHT = 1e-6;
const CHECK_MASK = 255;
const PROGRESS_MS = 300;
const BEST_MS = 1500;
const CALIBRATION_SAMPLES = 300;
const CALIBRATION_PERCENTILE = 0.6;
const WARM_TEMPERATURE_SCALE = 0.3;
const TEMPERATURE_RATIO = 2000;
const CALIBRATION_TEMPERATURE = 1e-9;
const MIN_TEMPERATURE = 1e-6;
const RELOAD_AT = 0.75;
const RESTORE_EPSILON = 1e-12;

/**
 * The move mix. Ruin-and-recreate costs ~200 cheap moves, so it gets a small share: in
 * benchmarks 1–3 % beat the reference's 10 % on loose and tight cities alike, and an
 * adaptive (ALNS) mix starved it and greedy on tight ones.
 */
const PLACE_UNPLACED = 0.05;
const P_SWAP = PLACE_UNPLACED + 0.365;
const P_RELOCATE = P_SWAP + 0.31;
const P_SHIFT = P_RELOCATE + 0.155;
const P_GREEDY = P_SHIFT + 0.1;

const RELOCATE_TRIES = 25;
const RELOCATE_LOCAL = 0.6;
const RELOCATE_SPAN = 13;
const RELOCATE_RADIUS = 6;
const GREEDY_RADIUS = 6;
const GREEDY_RADIUS_SPREAD = 6;
const RUIN_MIN = 6;
const RUIN_SPREAD = 10;
const RUIN_MAX_ITEMS = 40;
const RUIN_MARGIN = 4;
const RUIN_CULTURE_FIRST = 0.4;
const RUIN_AREA_FIRST = 0.7;
const HALF = 0.5;
const DIRECTIONS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const countUnplaced = (layout: Layout): number =>
  layout.placed.filter((flag) => !flag).length;

/** [item, placed, x, y, rot] */
type SnapshotEntry = [number, number, number, number, number];
type Position = [number, number, number];

// The search runs millions of iterations: indexed loops over typed arrays are deliberate.
// oxlint-disable-next-line max-lines-per-function, max-statements, complexity
export const createEngine = (
  input: EngineInput,
  { now = Date.now, stats }: EngineEnvironment = {}
): Engine => {
  const { W, H, terrain, items } = input;
  const count = items.length;
  const { tiered, areaInside } = input.opts;
  const allowRotation = input.opts.rotate;
  const random = mulberry32(input.opts.seed || 12_345);

  const occupancy = new Int16Array(W * H);
  const px = new Int16Array(count);
  const py = new Int16Array(count);
  const rotation = new Int8Array(count);
  const placed = new Uint8Array(count);
  const happiness = new Float64Array(count);

  const producers: number[] = [];
  const cultures: number[] = [];
  const movable: number[] = [];
  const isProducer = new Uint8Array(count);
  const isCulture = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const item = items[i];
    if (item.K > 0 && item.M > 0) {
      producers.push(i);
      isProducer[i] = 1;
    }
    if (item.culture && item.culture[1] > 0) {
      cultures.push(i);
      isCulture[i] = 1;
    }
    if (!item.lock) {
      movable.push(i);
    }
  }
  const signatures = items.map((item) =>
    [
      item.w,
      item.h,
      item.water ? 1 : 0,
      item.K,
      item.M,
      item.culture ? item.culture.join("/") : "",
    ].join(",")
  );

  let lambda = tiered ? DEFAULT_LAMBDA : 0;
  let sumTrue = 0;
  let sumLin = 0;
  let unplaced = count;
  const { totalW } = input;
  const penalty = unplacedPenalty(totalW);

  for (let cell = 0; cell < W * H; cell += 1) {
    occupancy[cell] = terrain[cell] ? FREE : BLOCKED;
  }
  for (const fixed of input.fixed) {
    for (let { y } = fixed; y < fixed.y + fixed.h; y += 1) {
      for (let { x } = fixed; x < fixed.x + fixed.w; x += 1) {
        if (x >= 0 && y >= 0 && x < W && y < H) {
          occupancy[y * W + x] = BLOCKED;
        }
      }
    }
  }

  const widthOf = (i: number, rot: number): number =>
    rot ? items[i].h : items[i].w;
  const heightOf = (i: number, rot: number): number =>
    rot ? items[i].w : items[i].h;
  const canRotate = (i: number): boolean =>
    allowRotation && items[i].w !== items[i].h;

  /**
   * Free run per cell: how many free cells of the cell's own terrain start at it, going
   * right. `canPlace` then checks one cell per footprint row.
   */
  const freeRun = new Int16Array(W * H);
  const runAt = (cell: number, x: number): number => {
    if (occupancy[cell] !== FREE) {
      return 0;
    }
    return x + 1 < W &&
      occupancy[cell + 1] === FREE &&
      terrain[cell + 1] === terrain[cell]
      ? freeRun[cell + 1] + 1
      : 1;
  };
  for (let y = 0; y < H; y += 1) {
    for (let x = W - 1; x >= 0; x -= 1) {
      freeRun[y * W + x] = runAt(y * W + x, x);
    }
  }
  /** Recomputes row y after cells [fromX, toX] changed; stops once the runs agree again. */
  const refreshRow = (y: number, fromX: number, toX: number): void => {
    const row = y * W;
    for (let x = toX; x >= 0; x -= 1) {
      const cell = row + x;
      const next = runAt(cell, x);
      if (x < fromX && freeRun[cell] === next) {
        return;
      }
      freeRun[cell] = next;
    }
  };

  /** Placement checks and evaluations so far: the cost measure of the moves. */
  let work = 0;

  /**
   * 0 when i fits at (x, y, rot) (in bounds), else how many anchors to the right also fail:
   * a row that blocks x blocks every anchor inside the same short free run.
   */
  const misfit = (i: number, x: number, y: number, rot: number): number => {
    work += 1;
    const w = widthOf(i, rot);
    const need = items[i].water ? 2 : 1;
    for (
      let cell = y * W + x, end = cell + heightOf(i, rot) * W;
      cell < end;
      cell += W
    ) {
      if (terrain[cell] !== need || freeRun[cell] < w) {
        return Math.max(1, freeRun[cell]);
      }
    }
    return 0;
  };

  const canPlace = (i: number, x: number, y: number, rot: number): boolean =>
    x >= 0 &&
    y >= 0 &&
    x + widthOf(i, rot) <= W &&
    y + heightOf(i, rot) <= H &&
    misfit(i, x, y, rot) === 0;

  /**
   * Happiness grids, one per producer footprint: cell (x, y) holds the points a building of
   * that footprint anchored at (x, y) gets from the static sources and the placed culture
   * sources. A footprint at x overlaps a reach zone [zx, zx + zw) exactly when
   * zx − w < x < zx + zw, so a source adds its points to one rectangle of each grid.
   */
  const grids: Float64Array[] = [];
  const gridW: number[] = [];
  const gridH: number[] = [];
  const shapeOf = new Int16Array(2 * count);
  const statics = staticSources(input);
  {
    const byShape = new Map<string, number>();
    const gridFor = (w: number, h: number): number => {
      const key = `${w}x${h}`;
      const known = byShape.get(key);
      if (known !== undefined) {
        return known;
      }
      const grid = new Float64Array(W * H);
      for (let y = 0; y + h <= H; y += 1) {
        for (let x = 0; x + w <= W; x += 1) {
          grid[y * W + x] = staticHappiness(statics, x, y, w, h, areaInside);
        }
      }
      byShape.set(key, grids.length);
      grids.push(grid);
      gridW.push(w);
      gridH.push(h);
      return grids.length - 1;
    };
    for (const i of producers) {
      shapeOf[2 * i] = gridFor(items[i].w, items[i].h);
      shapeOf[2 * i + 1] = gridFor(items[i].h, items[i].w);
    }
  }

  /** Adds `delta` to the anchors of every grid that culture source c (placed) reaches. */
  const spreadToGrids = (c: number, delta: number): void => {
    const range = items[c].culture?.[0] ?? 0;
    const zx = px[c] - range;
    const zy = py[c] - range;
    const zw = widthOf(c, rotation[c]) + 2 * range;
    const zh = heightOf(c, rotation[c]) + 2 * range;
    for (let g = 0; g < grids.length; g += 1) {
      const grid = grids[g];
      const x0 = Math.max(0, zx - gridW[g] + 1);
      const x1 = Math.min(W - gridW[g], zx + zw - 1);
      const y0 = Math.max(0, zy - gridH[g] + 1);
      const y1 = Math.min(H - gridH[g], zy + zh - 1);
      for (let y = y0; y <= y1; y += 1) {
        for (let cell = y * W + x0, end = y * W + x1; cell <= end; cell += 1) {
          grid[cell] += delta;
        }
      }
      work += 1;
    }
  };

  const value = (i: number, h: number): number =>
    items[i].K * effectiveHappiness(h, items[i].M, tiered);
  const linear = (i: number, h: number): number =>
    items[i].K * Math.min(h, items[i].M);

  /** Happiness producer i would have at (x, y, rot); i itself must not be spreading. */
  const happinessAt = (i: number, x: number, y: number, rot: number): number =>
    grids[shapeOf[2 * i + rot]][y * W + x];

  const setOccupancy = (i: number, mark: number): void => {
    const w = widthOf(i, rotation[i]);
    const h = heightOf(i, rotation[i]);
    for (let yy = py[i]; yy < py[i] + h; yy += 1) {
      for (let xx = px[i]; xx < px[i] + w; xx += 1) {
        occupancy[yy * W + xx] = mark;
      }
      refreshRow(yy, px[i], px[i] + w - 1);
    }
  };

  /** Adds `delta` points to every placed producer in the culture reach of item i. */
  const spreadCulture = (i: number, delta: number): void => {
    const { culture } = items[i];
    if (!culture) {
      return;
    }
    const [range] = culture;
    spreadToGrids(i, delta);
    const ex = px[i] - range;
    const ey = py[i] - range;
    const ew = widthOf(i, rotation[i]) + 2 * range;
    const eh = heightOf(i, rotation[i]) + 2 * range;
    for (const q of producers) {
      if (
        q !== i &&
        placed[q] &&
        rectsOverlap(
          px[q],
          py[q],
          widthOf(q, rotation[q]),
          heightOf(q, rotation[q]),
          ex,
          ey,
          ew,
          eh
        )
      ) {
        const old = happiness[q];
        const next = old + delta;
        sumTrue += value(q, next) - value(q, old);
        sumLin += linear(q, next) - linear(q, old);
        happiness[q] = next;
      }
    }
  };

  const place = (i: number, x: number, y: number, rot: number): void => {
    px[i] = x;
    py[i] = y;
    rotation[i] = rot;
    placed[i] = 1;
    unplaced -= 1;
    setOccupancy(i, i);
    if (isProducer[i]) {
      const h = happinessAt(i, x, y, rot);
      happiness[i] = h;
      sumTrue += value(i, h);
      sumLin += linear(i, h);
    }
    if (isCulture[i]) {
      spreadCulture(i, items[i].culture?.[1] ?? 0);
    }
  };

  const remove = (i: number): void => {
    if (!placed[i]) {
      return;
    }
    setOccupancy(i, FREE);
    placed[i] = 0;
    unplaced += 1;
    if (isProducer[i]) {
      sumTrue -= value(i, happiness[i]);
      sumLin -= linear(i, happiness[i]);
      happiness[i] = 0;
    }
    if (isCulture[i]) {
      spreadCulture(i, -(items[i].culture?.[1] ?? 0));
    }
  };

  const shaped = (): number => sumTrue + lambda * sumLin - penalty * unplaced;
  const trueScore = (): number => sumTrue - penalty * unplaced;

  /** Share of the footprint's perimeter-neighbour cells that are occupied or out of bounds. */
  const contact = (i: number, x: number, y: number, rot: number): number => {
    const w = widthOf(i, rot);
    const h = heightOf(i, rot);
    let touching = 0;
    for (let xx = x; xx < x + w; xx += 1) {
      if (y - 1 < 0 || occupancy[(y - 1) * W + xx] !== FREE) {
        touching += 1;
      }
      if (y + h >= H || occupancy[(y + h) * W + xx] !== FREE) {
        touching += 1;
      }
    }
    for (let yy = y; yy < y + h; yy += 1) {
      if (x - 1 < 0 || occupancy[yy * W + x - 1] !== FREE) {
        touching += 1;
      }
      if (x + w >= W || occupancy[yy * W + x + w] !== FREE) {
        touching += 1;
      }
    }
    return touching / (2 * (w + h));
  };

  /**
   * Shaped gain culture source i would give the placed producers from each anchor of the
   * window [x0, x1] × [y0, y1], for footprint w × h. Each producer's gain is fixed during a
   * scan, and its anchors form a rectangle, so a 2D difference array sums them all at once:
   * afterwards `cultureGain[(y − y0)·(x1 − x0 + 2) + x − x0]` is the gain at (x, y).
   */
  const cultureGain = new Float64Array((W + 2) * (H + 2));
  const fillCultureGain = (
    i: number,
    w: number,
    h: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number
  ): void => {
    const [range, points] = items[i].culture ?? [0, 0];
    const stride = x1 - x0 + 2;
    const rows = y1 - y0 + 2;
    cultureGain.fill(0, 0, stride * rows);
    for (const q of producers) {
      if (q === i || !placed[q]) {
        continue;
      }
      const old = happiness[q];
      const gain =
        value(q, old + points) -
        value(q, old) +
        lambda * (linear(q, old + points) - linear(q, old));
      if (gain === 0) {
        continue;
      }
      // Anchors x with x − range < qx + qw and qx < x + w + range.
      const ax0 = Math.max(x0, px[q] - w - range + 1);
      const ax1 = Math.min(x1, px[q] + widthOf(q, rotation[q]) + range - 1);
      const ay0 = Math.max(y0, py[q] - h - range + 1);
      const ay1 = Math.min(y1, py[q] + heightOf(q, rotation[q]) + range - 1);
      if (ax0 > ax1 || ay0 > ay1) {
        continue;
      }
      const top = (ay0 - y0) * stride;
      const bottom = (ay1 + 1 - y0) * stride;
      cultureGain[top + ax0 - x0] += gain;
      cultureGain[top + ax1 + 1 - x0] -= gain;
      cultureGain[bottom + ax0 - x0] -= gain;
      cultureGain[bottom + ax1 + 1 - x0] += gain;
    }
    for (let row = 0; row < rows; row += 1) {
      const base = row * stride;
      for (let column = 1; column < stride; column += 1) {
        cultureGain[base + column] += cultureGain[base + column - 1];
      }
      if (row > 0) {
        for (let column = 0; column < stride; column += 1) {
          cultureGain[base + column] += cultureGain[base - stride + column];
        }
      }
    }
    work += producers.length;
  };

  // Tie-break weight for compactness; scaled up when packing is tight.
  let compactWeight = LOOSE_COMPACT_WEIGHT * totalW;
  let tight = false;

  /** The best anchor for i in the window by shaped gain + compactness, or null. */
  const bestPosition = (
    i: number,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number
  ): Position | null => {
    let best: Position | null = null;
    let bestValue = -Infinity;
    const rotations = canRotate(i) ? [0, 1] : [0];
    const x0 = Math.max(0, fromX);
    const y0 = Math.max(0, fromY);
    for (const rot of rotations) {
      const x1 = Math.min(W - widthOf(i, rot), toX);
      const y1 = Math.min(H - heightOf(i, rot), toY);
      if (x1 < x0 || y1 < y0) {
        continue;
      }
      const spreads = isCulture[i] === 1;
      if (spreads) {
        fillCultureGain(i, widthOf(i, rot), heightOf(i, rot), x0, y0, x1, y1);
      }
      const stride = x1 - x0 + 2;
      for (let y = y0; y <= y1; y += 1) {
        for (let x = x0; x <= x1;) {
          const skip = misfit(i, x, y, rot);
          if (skip > 0) {
            x += skip;
            continue;
          }
          let gain = 0;
          if (isProducer[i]) {
            const s = happinessAt(i, x, y, rot);
            gain += value(i, s) + lambda * linear(i, s);
          }
          if (spreads) {
            gain += cultureGain[(y - y0) * stride + x - x0];
          }
          const tie = TIE_BREAK * random();
          // Contact is at most 1: skip counting it when even full contact can't win.
          if (gain + compactWeight + tie > bestValue) {
            const candidate =
              gain + compactWeight * contact(i, x, y, rot) + tie;
            if (candidate > bestValue) {
              bestValue = candidate;
              best = [x, y, rot];
            }
          }
          x += 1;
        }
      }
    }
    return best;
  };

  const firstFit = (i: number): Position | null =>
    bestPosition(i, 0, 0, W - 1, H - 1);

  const area = (i: number): number => items[i].w * items[i].h;

  let constructed = false;
  const construct = (): void => {
    if (constructed) {
      return;
    }
    constructed = true;
    for (let i = 0; i < count; i += 1) {
      const { lock } = items[i];
      if (lock) {
        if (canPlace(i, lock[0], lock[1], lock[2] || 0)) {
          place(i, lock[0], lock[1], lock[2] || 0);
        } else {
          // An invalid pin (e.g. its expansion was locked again) makes the item movable.
          movable.push(i);
        }
      }
    }
    const warm = input.init;
    if (warm) {
      for (let q = 0; q < count; q += 1) {
        const rot = warm.rot[q] || 0;
        if (
          !placed[q] &&
          warm.placed[q] &&
          canPlace(q, warm.px[q], warm.py[q], rot)
        ) {
          place(q, warm.px[q], warm.py[q], rot);
        }
      }
    }
    const order = movable
      .filter((i) => !placed[i])
      .toSorted(
        (a, b) =>
          area(b) - area(a) || items[b].K * items[b].M - items[a].K * items[a].M
      );
    // Pass 1: pure packing, big items first; the annealing rearranges afterwards.
    const saved = compactWeight;
    compactWeight = PACKING_WEIGHT * totalW;
    for (const i of order) {
      const position = firstFit(i);
      if (position) {
        place(i, ...position);
      }
    }
    compactWeight = saved;
    let free = 0;
    for (let cell = 0; cell < W * H; cell += 1) {
      if (occupancy[cell] === FREE) {
        free += 1;
      }
    }
    tight = unplaced > 0 || free < TIGHT_FREE_SHARE * W * H;
    if (tight) {
      compactWeight = TIGHT_COMPACT_WEIGHT * totalW;
    }
  };

  const pickMovable = (): number =>
    movable[Math.floor(random() * movable.length)];
  const randomInt = (span: number): number => Math.floor(random() * span);

  const snapshot = (list: readonly number[]): SnapshotEntry[] =>
    list.map((i) => [i, placed[i], px[i], py[i], rotation[i]]);

  const restore = (snap: readonly SnapshotEntry[]): void => {
    for (const [i] of snap) {
      remove(i);
    }
    for (const [i, wasPlaced, x, y, rot] of snap) {
      if (wasPlaced) {
        place(i, x, y, rot);
      }
    }
  };

  const randomRotation = (i: number): number => {
    if (!canRotate(i)) {
      return 0;
    }
    return random() < HALF ? 0 : 1;
  };

  const tryRelocate = (): SnapshotEntry[] | null => {
    const i = pickMovable();
    const wasPlaced = placed[i] === 1;
    const oldX = px[i];
    const oldY = py[i];
    const snap = snapshot([i]);
    remove(i);
    const local = random() < RELOCATE_LOCAL && wasPlaced;
    for (let attempt = 0; attempt < RELOCATE_TRIES; attempt += 1) {
      const rot = randomRotation(i);
      let x = 0;
      let y = 0;
      if (local) {
        x = oldX + randomInt(RELOCATE_SPAN) - RELOCATE_RADIUS;
        y = oldY + randomInt(RELOCATE_SPAN) - RELOCATE_RADIUS;
      } else {
        x = randomInt(W);
        y = randomInt(H);
      }
      if (canPlace(i, x, y, rot)) {
        place(i, x, y, rot);
        return snap;
      }
    }
    restore(snap);
    return null;
  };

  /** Puts item a at one of the 4 corner alignments of the rectangle. */
  const tryAt = (
    a: number,
    ax: number,
    ay: number,
    aw: number,
    ah: number,
    rot: number
  ): boolean => {
    const w = widthOf(a, rot);
    const h = heightOf(a, rot);
    const candidates: [number, number][] = [
      [ax, ay],
      [ax + aw - w, ay],
      [ax, ay + ah - h],
      [ax + aw - w, ay + ah - h],
    ];
    const offset = randomInt(4);
    for (let k = 0; k < 4; k += 1) {
      const [x, y] = candidates[(k + offset) % 4];
      if (canPlace(a, x, y, rot)) {
        place(a, x, y, rot);
        return true;
      }
    }
    return false;
  };

  /** Swaps placed items i and j (corner-aligned in each other's spot), or returns null. */
  const swapPair = (i: number, j: number): SnapshotEntry[] | null => {
    if (
      i === j ||
      !placed[i] ||
      !placed[j] ||
      signatures[i] === signatures[j]
    ) {
      return null;
    }
    const snap = snapshot([i, j]);
    const ri = rotation[i];
    const rj = rotation[j];
    const [ix, iy, iw, ih] = [px[i], py[i], widthOf(i, ri), heightOf(i, ri)];
    const [jx, jy, jw, jh] = [px[j], py[j], widthOf(j, rj), heightOf(j, rj)];
    remove(i);
    remove(j);
    const iMoved =
      tryAt(i, jx, jy, jw, jh, ri) ||
      (allowRotation && tryAt(i, jx, jy, jw, jh, 1 - ri));
    if (iMoved) {
      const jMoved =
        tryAt(j, ix, iy, iw, ih, rj) ||
        (allowRotation && tryAt(j, ix, iy, iw, ih, 1 - rj));
      if (jMoved) {
        return snap;
      }
    }
    restore(snap);
    return null;
  };

  const trySwap = (): SnapshotEntry[] | null =>
    swapPair(pickMovable(), pickMovable());

  const tryGreedy = (): SnapshotEntry[] | null => {
    const i = pickMovable();
    if (!placed[i]) {
      return null;
    }
    const oldX = px[i];
    const oldY = py[i];
    const oldRot = rotation[i];
    const snap = snapshot([i]);
    remove(i);
    const radius = GREEDY_RADIUS + randomInt(GREEDY_RADIUS_SPREAD);
    const position = bestPosition(
      i,
      oldX - radius,
      oldY - radius,
      oldX + radius,
      oldY + radius
    );
    if (
      position &&
      (position[0] !== oldX || position[1] !== oldY || position[2] !== oldRot)
    ) {
      place(i, ...position);
      return snap;
    }
    restore(snap);
    return null;
  };

  const tryShift = (): SnapshotEntry[] | null => {
    const i = pickMovable();
    if (!placed[i]) {
      return null;
    }
    const oldX = px[i];
    const oldY = py[i];
    const oldRot = rotation[i];
    const snap = snapshot([i]);
    remove(i);
    const [dx, dy] = DIRECTIONS[randomInt(DIRECTIONS.length)];
    const step = 1 + randomInt(2);
    const x = oldX + dx * step;
    const y = oldY + dy * step;
    if (canPlace(i, x, y, oldRot)) {
      place(i, x, y, oldRot);
      return snap;
    }
    restore(snap);
    return null;
  };

  const shuffle = (list: number[]): void => {
    for (let s = list.length - 1; s > 0; s -= 1) {
      const r = randomInt(s + 1);
      [list[s], list[r]] = [list[r], list[s]];
    }
  };

  const tryRuin = (): SnapshotEntry[] | null => {
    const rw = RUIN_MIN + randomInt(RUIN_SPREAD);
    const rh = RUIN_MIN + randomInt(RUIN_SPREAD);
    const rx = randomInt(W - rw + 1);
    const ry = randomInt(H - rh + 1);
    const set: number[] = [];
    for (const i of movable) {
      if (!placed[i]) {
        if (random() < HALF) {
          set.push(i);
        }
      } else if (
        rectsOverlap(
          px[i],
          py[i],
          widthOf(i, rotation[i]),
          heightOf(i, rotation[i]),
          rx,
          ry,
          rw,
          rh
        )
      ) {
        set.push(i);
      }
    }
    if (set.length === 0 || set.length > RUIN_MAX_ITEMS) {
      return null;
    }
    const snap = snapshot(set);
    for (const i of set) {
      remove(i);
    }
    const mode = random();
    if (mode < RUIN_CULTURE_FIRST) {
      set.sort((a, b) => isCulture[b] - isCulture[a] || area(b) - area(a));
    } else if (mode < RUIN_AREA_FIRST) {
      set.sort((a, b) => area(b) - area(a));
    } else {
      shuffle(set);
    }
    for (const i of set) {
      const position =
        bestPosition(
          i,
          rx - RUIN_MARGIN,
          ry - RUIN_MARGIN,
          rx + rw + RUIN_MARGIN,
          ry + rh + RUIN_MARGIN
        ) ?? (tight ? firstFit(i) : null);
      if (position) {
        place(i, ...position);
      }
    }
    return snap;
  };

  const tryPlaceUnplaced = (): SnapshotEntry[] | null => {
    const waiting = movable.filter((i) => !placed[i]);
    if (waiting.length === 0) {
      return null;
    }
    const i = waiting[randomInt(waiting.length)];
    const position = firstFit(i);
    if (!position) {
      return null;
    }
    const snap = snapshot([i]);
    place(i, ...position);
    return snap;
  };

  /** The kind of the last move tried, for the statistics. */
  let lastKind = "";
  const tryMove = (): SnapshotEntry[] | null => {
    const r = random();
    if (unplaced && r < PLACE_UNPLACED) {
      lastKind = "place";
      return tryPlaceUnplaced();
    }
    if (r < P_SWAP) {
      lastKind = "swap";
      return trySwap();
    }
    if (r < P_RELOCATE) {
      lastKind = "relocate";
      return tryRelocate();
    }
    if (r < P_SHIFT) {
      lastKind = "shift";
      return tryShift();
    }
    if (r < P_GREEDY) {
      lastKind = "greedy";
      return tryGreedy();
    }
    lastKind = "ruin";
    return tryRuin();
  };

  let moveStarted = 0;
  /** Counts a finished move in `stats`. */
  const record = (
    workBefore: number,
    valid: boolean,
    accepted: boolean,
    improved: boolean
  ): void => {
    if (!stats) {
      return;
    }
    const entry = stats[lastKind] ?? {
      accepted: 0,
      calls: 0,
      improved: 0,
      ms: 0,
      valid: 0,
      work: 0,
    };
    const time = performance.now();
    entry.ms += time - moveStarted;
    moveStarted = time;
    entry.calls += 1;
    entry.valid += valid ? 1 : 0;
    entry.accepted += accepted ? 1 : 0;
    entry.improved += improved ? 1 : 0;
    entry.work += work - workBefore;
    stats[lastKind] = entry;
  };

  const exportLayout = (): Layout => ({
    placed: [...placed],
    px: [...px],
    py: [...py],
    rot: [...rotation],
  });

  const loadState = (layout: Layout): void => {
    for (let i = 0; i < count; i += 1) {
      remove(i);
    }
    for (let i = 0; i < count; i += 1) {
      if (layout.placed[i]) {
        place(i, layout.px[i], layout.py[i], layout.rot[i]);
      }
    }
  };

  const initial = (): Layout => {
    construct();
    return exportLayout();
  };

  const start = (callbacks: RunCallbacks = {}): Search => {
    construct();
    const { timeMs } = input.opts;
    const maxIterations = input.opts.maxIterations ?? Infinity;
    const started = now();
    const initialLambda = lambda;
    const deltas: number[] = [];
    const search = {
      best: exportLayout(),
      bestScore: trueScore() + BEST_LIN_WEIGHT * sumLin,
      current: 0,
      finished: false,
      iterations: 0,
      lastBestSent: 0,
      lastProgress: started,
      reloaded: false,
      sliceEnd: Infinity,
      t0: null as number | null,
      tEnd: 0,
      temperature: 1,
    };

    const saveBest = (): boolean => {
      const candidate = trueScore() + BEST_LIN_WEIGHT * sumLin;
      if (candidate <= search.bestScore) {
        return false;
      }
      search.bestScore = candidate;
      search.best = exportLayout();
      return true;
    };

    /**
     * Every 256 iterations: schedule, shaping, the one-off reload and progress. Returns
     * "done" when the time budget is used, "pause" at the end of a slice.
     */
    const checkpoint = (): "done" | "pause" | "go" => {
      const time = now();
      const fraction = (time - started) / timeMs;
      if (fraction >= 1) {
        return "done";
      }
      if (search.t0 !== null) {
        search.temperature = search.t0 * (search.tEnd / search.t0) ** fraction;
      }
      const nextLambda = tiered
        ? initialLambda * (1 - fraction) + LAMBDA_FLOOR
        : 0;
      if (nextLambda !== lambda) {
        lambda = nextLambda;
        search.current = shaped();
      }
      if (!search.reloaded && fraction > RELOAD_AT) {
        search.reloaded = true;
        const currentBest = trueScore() + BEST_LIN_WEIGHT * sumLin;
        if (currentBest < search.bestScore - RESTORE_EPSILON) {
          loadState(search.best);
          search.current = shaped();
        }
      }
      if (time - search.lastProgress > PROGRESS_MS && callbacks.onProgress) {
        search.lastProgress = time;
        callbacks.onProgress({
          best: search.bestScore,
          current: trueScore(),
          fraction,
          iterations: search.iterations,
          unplaced: countUnplaced(search.best),
        });
      }
      return time >= search.sliceEnd ? "pause" : "go";
    };

    /** Collects |Δ| at ~zero temperature until T0 can be set (§6.4). */
    const calibrate = (delta: number): void => {
      if (delta !== 0 && Math.abs(delta) < penalty / 2) {
        deltas.push(Math.abs(delta));
      }
      if (deltas.length < CALIBRATION_SAMPLES) {
        return;
      }
      deltas.sort((left, right) => left - right);
      const scale = input.init ? WARM_TEMPERATURE_SCALE : 1;
      const sample = deltas[Math.floor(deltas.length * CALIBRATION_PERCENTILE)];
      search.t0 = (sample || MIN_TEMPERATURE) * scale;
      search.tEnd = search.t0 / TEMPERATURE_RATIO;
      search.temperature = search.t0;
    };

    const accept = (next: number): void => {
      search.current = next;
      if (
        saveBest() &&
        callbacks.onBest &&
        now() - search.lastBestSent > BEST_MS
      ) {
        search.lastBestSent = now();
        callbacks.onBest(search.best);
      }
    };

    const finish = (): false => {
      if (!search.finished) {
        search.finished = true;
        loadState(search.best);
      }
      return false;
    };

    if (movable.length === 0 || (producers.length === 0 && !unplaced)) {
      search.finished = true;
      loadState(search.best);
    }
    search.current = shaped();

    const step = (sliceMs: number): boolean => {
      if (search.finished) {
        return false;
      }
      search.sliceEnd = now() + sliceMs;
      // The first checkpoint of a slice must not pause, or a tiny slice would make no progress.
      let fresh = true;
      while (search.iterations < maxIterations) {
        // oxlint-disable-next-line no-bitwise -- cheap "every 256 iterations" check
        if ((search.iterations & CHECK_MASK) === 0) {
          const verdict = checkpoint();
          if (verdict === "done") {
            return finish();
          }
          if (verdict === "pause" && !fresh) {
            return true;
          }
        }
        fresh = false;
        search.iterations += 1;
        const workBefore = work;
        if (stats) {
          moveStarted = performance.now();
        }
        const snap = tryMove();
        if (snap) {
          const next = shaped();
          const delta = next - search.current;
          if (search.t0 === null) {
            calibrate(delta);
          }
          const t =
            search.t0 === null ? CALIBRATION_TEMPERATURE : search.temperature;
          if (delta >= 0 || random() < Math.exp(delta / t)) {
            accept(next);
            record(workBefore, true, true, delta > 0);
          } else {
            restore(snap);
            record(workBefore, true, false, false);
          }
        } else {
          record(workBefore, false, false, false);
        }
      }
      return finish();
    };

    return { result: () => search.best, step };
  };

  const run = (callbacks: RunCallbacks = {}): Layout => {
    const search = start(callbacks);
    while (search.step(Infinity)) {
      // A slice without an end runs to the end of the time budget.
    }
    return search.result();
  };

  const state = (): EngineState => ({
    happiness: [...happiness],
    score: trueScore(),
  });

  return { canPlace, initial, run, start, state };
};

/** Runs one search and returns the best layout. */
export const optimize = (
  input: EngineInput,
  callbacks?: RunCallbacks
): Layout => createEngine(input).run(callbacks);
