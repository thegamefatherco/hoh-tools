import type { EngineInput, EngineItem, Layout } from "./input.ts";
import { rectsOverlap } from "./rect.ts";

const THIRDS = 3;

/** Happiness thresholds of tiers 1, 2 and 3: round(M/3), round(2M/3), M. */
export const tierThresholds = (M: number): [number, number, number] => [
  Math.round(M / THIRDS),
  Math.round((2 * M) / THIRDS),
  M,
];

/** 3 at full happiness, 2 from ⅔, 1 from ⅓, else 0; -1 when the building has no cap. */
export const tierOf = (H: number, M: number): number => {
  if (!M) {
    return -1;
  }
  const [t1, t2] = tierThresholds(M);
  if (H >= M) {
    return 3;
  }
  if (H >= t2) {
    return 2;
  }
  return H >= t1 ? 1 : 0;
};

/** Happiness that pays: the tier step (tiered model) or min(H, M) (linear model). */
export const effectiveHappiness = (
  H: number,
  M: number,
  tiered: boolean
): number => {
  if (!M) {
    return 0;
  }
  if (!tiered) {
    return Math.min(H, M);
  }
  const [t1, t2] = tierThresholds(M);
  if (H >= M) {
    return M;
  }
  if (H >= t2) {
    return t2;
  }
  return H >= t1 ? t1 : 0;
};

/** Points still needed for the next tier, or 0 at the top tier. */
export const pointsToNextTier = (H: number, M: number): number => {
  const tier = tierOf(H, M);
  if (tier < 0 || tier >= THIRDS) {
    return 0;
  }
  return tierThresholds(M)[tier] - H;
};

/** A static culture source: [x, y, w, h, points, isCityArea]. */
export type StaticSource = [number, number, number, number, number, boolean];

/** Fixed buildings' reach zones and city culture areas. */
export const staticSources = (
  input: Pick<EngineInput, "areas" | "fixed">
): StaticSource[] => {
  const sources: StaticSource[] = [];
  for (const fixed of input.fixed) {
    if (fixed.culture && fixed.culture[1] > 0) {
      const [range, points] = fixed.culture;
      sources.push([
        fixed.x - range,
        fixed.y - range,
        fixed.w + 2 * range,
        fixed.h + 2 * range,
        points,
        false,
      ]);
    }
  }
  for (const area of input.areas) {
    sources.push([area.x, area.y, area.w, area.h, area.points, true]);
  }
  return sources;
};

/** Points a building at (x, y, w, h) gets from the static sources (§4.1). */
export const staticHappiness = (
  sources: readonly StaticSource[],
  x: number,
  y: number,
  w: number,
  h: number,
  areaInside: boolean
): number => {
  let sum = 0;
  for (const [sx, sy, sw, sh, points, isArea] of sources) {
    if (isArea && areaInside) {
      if (x >= sx && y >= sy && x + w <= sx + sw && y + h <= sy + sh) {
        sum += points;
      }
    } else if (rectsOverlap(x, y, w, h, sx, sy, sw, sh)) {
      sum += points;
    }
  }
  return sum;
};

export const itemDims = (
  item: EngineItem,
  rotated: number
): [number, number] => (rotated ? [item.h, item.w] : [item.w, item.h]);

/** Whether placed culture source `source` reaches placed item `target`. */
export const reaches = (
  input: Pick<EngineInput, "items">,
  layout: Layout,
  source: number,
  target: number
): boolean => {
  const sourceItem = input.items[source];
  if (
    source === target ||
    !sourceItem.culture ||
    !(sourceItem.culture[1] > 0)
  ) {
    return false;
  }
  if (!layout.placed[source] || !layout.placed[target]) {
    return false;
  }
  const [range] = sourceItem.culture;
  const [sw, sh] = itemDims(sourceItem, layout.rot[source]);
  const [tw, th] = itemDims(input.items[target], layout.rot[target]);
  return rectsOverlap(
    layout.px[target],
    layout.py[target],
    tw,
    th,
    layout.px[source] - range,
    layout.py[source] - range,
    sw + 2 * range,
    sh + 2 * range
  );
};

/** Happiness of every placed item (0 for unplaced ones). Pure, full recomputation. */
export const evaluateLayout = (
  input: EngineInput,
  layout: Layout
): number[] => {
  const sources = staticSources(input);
  const happiness = input.items.map(() => 0);
  for (let index = 0; index < input.items.length; index += 1) {
    if (!layout.placed[index]) {
      continue;
    }
    const [w, h] = itemDims(input.items[index], layout.rot[index]);
    let sum = staticHappiness(
      sources,
      layout.px[index],
      layout.py[index],
      w,
      h,
      input.opts.areaInside
    );
    for (let source = 0; source < input.items.length; source += 1) {
      if (reaches(input, layout, source, index)) {
        sum += input.items[source].culture?.[1] ?? 0;
      }
    }
    happiness[index] = sum;
  }
  return happiness;
};

/** Penalty per unplaced item: placing everything dominates any bonus gain. */
export const unplacedPenalty = (totalW: number): number => 4 * totalW + 1;

/** Σ K·eff(H) over placed items − PEN·(#unplaced) (§5). */
export const scoreLayout = (input: EngineInput, layout: Layout): number => {
  const happiness = evaluateLayout(input, layout);
  let score = 0;
  let unplaced = 0;
  for (const [index, item] of input.items.entries()) {
    if (layout.placed[index]) {
      score +=
        item.K *
        effectiveHappiness(happiness[index], item.M, input.opts.tiered);
    } else {
      unplaced += 1;
    }
  }
  return score - unplacedPenalty(input.totalW) * unplaced;
};

export interface CategoryReport {
  /** Σ base output per hour of placed buildings. */
  base: number;
  /** Σ k·eff(H): bonus per hour (percent terms: fraction). */
  bonus: number;
  category: string;
  count: number;
  /** Σ k·M: the bonus at full happiness. */
  max: number;
  percent: boolean;
  /** Buildings in tiers 0, 1, 2 and 3. */
  tiers: [number, number, number, number];
}

export interface LayoutReport {
  categories: CategoryReport[];
  happiness: number[];
  score: number;
  /** Indices of items that could not be placed. */
  unplaced: number[];
}

export const reportLayout = (
  input: EngineInput,
  layout: Layout
): LayoutReport => {
  const happiness = evaluateLayout(input, layout);
  const byCategory = new Map<string, CategoryReport>();
  const unplaced: number[] = [];
  for (const [index, item] of input.items.entries()) {
    if (!layout.placed[index]) {
      unplaced.push(index);
      continue;
    }
    const H = happiness[index];
    const effective = effectiveHappiness(H, item.M, input.opts.tiered);
    for (const term of item.terms) {
      const entry = byCategory.get(term.category) ?? {
        base: 0,
        bonus: 0,
        category: term.category,
        count: 0,
        max: 0,
        percent: term.percent,
        tiers: [0, 0, 0, 0],
      };
      entry.base += term.base;
      entry.bonus += term.k * effective;
      entry.max += term.k * item.M;
      entry.count += 1;
      entry.tiers[Math.max(0, tierOf(H, item.M))] += 1;
      byCategory.set(term.category, entry);
    }
  }
  return {
    categories: [...byCategory.values()],
    happiness,
    score: scoreLayout(input, layout),
    unplaced,
  };
};
