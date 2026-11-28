/* oxlint-disable no-bitwise -- positions are bit-packed into 32-bit words for the GPU */
import type { EngineInput, Layout } from "../input.ts";
import { staticSources, tierThresholds } from "../scoring.ts";

/** u32 words per item in the integer table: w, h, terrain needed, culture range, flags. */
export const ITEM_U = 5;
/** f32 words per item in the float table: K, M, tier 1, tier 2, culture points. */
export const ITEM_F = 5;
/** f32 words per static source: x, y, w, h, points, is a city area. */
export const STATIC_F = 6;

export const FLAG_PRODUCER = 1;
export const FLAG_CULTURE = 2;

const X_BITS = 12;
const Y_SHIFT = 12;
const ROT_SHIFT = 24;
const PLACED_SHIFT = 25;
const COORD_MASK = 0xf_ff;
const WATER_NEED = 2;
const LAND_NEED = 1;
const BITS_PER_WORD = 32;

/** The largest coordinate a packed position holds. */
export const MAX_COORD = COORD_MASK;

export interface ProblemCounts {
  count: number;
  cultureCount: number;
  H: number;
  movableCount: number;
  producerCount: number;
  staticCount: number;
  W: number;
  /** u32 words per chain in the occupancy bitset. */
  words: number;
}

/**
 * The problem as two flat tables the kernel reads. Integer table: items, terrain (0 where
 * nothing may stand, fixed buildings included), then the culture, producer and movable
 * item lists, then each item's swap signature id. Float table: items, then static sources.
 */
export interface PackedProblem {
  counts: ProblemCounts;
  floats: Float32Array;
  ints: Uint32Array;
}

/** x | y << 12 | rot << 24 | placed << 25. */
export const packPosition = (
  x: number,
  y: number,
  rot: number,
  placed: number
): number =>
  ((x & COORD_MASK) |
    ((y & COORD_MASK) << Y_SHIFT) |
    ((rot & 1) << ROT_SHIFT) |
    ((placed & 1) << PLACED_SHIFT)) >>>
  0;

export const packLayout = (layout: Layout): Uint32Array =>
  Uint32Array.from(layout.placed, (placed, index) =>
    packPosition(layout.px[index], layout.py[index], layout.rot[index], placed)
  );

export const unpackLayout = (words: Iterable<number>): Layout => {
  const layout: Layout = { placed: [], px: [], py: [], rot: [] };
  for (const word of words) {
    layout.px.push(word & COORD_MASK);
    layout.py.push((word >>> X_BITS) & COORD_MASK);
    layout.rot.push((word >>> ROT_SHIFT) & 1);
    layout.placed.push((word >>> PLACED_SHIFT) & 1);
  }
  return layout;
};

/** The same signature the CPU engine uses to skip swaps of identical items. */
const signatureIds = (input: EngineInput): number[] => {
  const ids = new Map<string, number>();
  return input.items.map((item) => {
    const key = [
      item.w,
      item.h,
      item.water ? 1 : 0,
      item.K,
      item.M,
      item.culture ? item.culture.join("/") : "",
    ].join(",");
    const known = ids.get(key);
    if (known !== undefined) {
      return known;
    }
    ids.set(key, ids.size);
    return ids.size - 1;
  });
};

/** Pinned items stay put, unless their pin could not be honoured in `start`. */
const isMovable = (
  input: EngineInput,
  start: Layout,
  index: number
): boolean => {
  const { lock } = input.items[index];
  if (!lock) {
    return true;
  }
  return !(
    start.placed[index] &&
    start.px[index] === lock[0] &&
    start.py[index] === lock[1]
  );
};

/** Terrain needed per cell; 0 on locked cells and under fixed buildings. */
const usableTerrain = (input: EngineInput): number[] => {
  const terrain = [...input.terrain];
  for (const fixed of input.fixed) {
    for (let { y } = fixed; y < fixed.y + fixed.h; y += 1) {
      for (let { x } = fixed; x < fixed.x + fixed.w; x += 1) {
        if (x >= 0 && y >= 0 && x < input.W && y < input.H) {
          terrain[y * input.W + x] = 0;
        }
      }
    }
  }
  return terrain;
};

/** Packs the problem for the kernel; `start` decides which pinned items can move. */
export const packProblem = (
  input: EngineInput,
  start: Layout
): PackedProblem => {
  const { items, W, H } = input;
  const cultures: number[] = [];
  const producers: number[] = [];
  const movable: number[] = [];
  const itemInts: number[] = [];
  const itemFloats: number[] = [];
  for (const [index, item] of items.entries()) {
    const isProducer = item.K > 0 && item.M > 0;
    const isCulture = item.culture !== null && item.culture[1] > 0;
    if (isProducer) {
      producers.push(index);
    }
    if (isCulture) {
      cultures.push(index);
    }
    if (isMovable(input, start, index)) {
      movable.push(index);
    }
    const [tier1, tier2] = tierThresholds(item.M);
    itemInts.push(
      item.w,
      item.h,
      item.water ? WATER_NEED : LAND_NEED,
      isCulture ? (item.culture?.[0] ?? 0) : 0,
      (isProducer ? FLAG_PRODUCER : 0) | (isCulture ? FLAG_CULTURE : 0)
    );
    itemFloats.push(
      item.K,
      item.M,
      tier1,
      tier2,
      isCulture ? (item.culture?.[1] ?? 0) : 0
    );
  }
  const statics = staticSources(input);
  const staticFloats = statics.flatMap(([x, y, w, h, points, isArea]) => [
    x,
    y,
    w,
    h,
    points,
    isArea ? 1 : 0,
  ]);
  return {
    counts: {
      count: items.length,
      cultureCount: cultures.length,
      H,
      movableCount: movable.length,
      producerCount: producers.length,
      staticCount: statics.length,
      W,
      words: Math.ceil((W * H) / BITS_PER_WORD),
    },
    floats: Float32Array.from([...itemFloats, ...staticFloats]),
    ints: Uint32Array.from([
      ...itemInts,
      ...usableTerrain(input),
      ...cultures,
      ...producers,
      ...movable,
      ...signatureIds(input),
    ]),
  };
};
