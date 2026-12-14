/**
 * Best full 5-slot builds for a hero from the whole item pool, items worn by other heroes
 * included.
 *
 * Groups are independent: a set bonus needs a whole group of one set (Armament = Hand + Garment,
 * Adornment = Hat + Neck + Ring), so a build's score is the sum of its two group scores. Within a
 * group the search keeps the top-K items per slot (no-set combos) plus the top-K per slot within
 * each set (those combos earn the bonus). This is exact for the top K combos: a combo using an
 * item outside its slot's top-K is matched or beaten by K combos that swap in a top-K item, since
 * plain sums only grow and same-set combos are covered by each set's own top-K.
 */
import { GROUPS, SETS, SLOT_IDS, heroWeights, setById } from "./data.ts";
import type { Weights } from "./data.ts";
import { MaxHeap } from "./heap.ts";
import type { OwnedHero, OwnedItem } from "./model.ts";
import { buildFit, buildScore, itemScore, setBonusScore } from "./score.ts";
import { activeSets } from "./stats.ts";
import type { StatMode } from "./stats.ts";

export interface SearchOptions {
  /** Items kept per slot (and per slot within each set); also the combos kept per group. */
  k?: number;
  /** "current" ranks items as they are now; "potential" as if levelled to max. */
  mode?: StatMode;
}

export interface BuildOptions extends SearchOptions {
  /** Builds returned. */
  top?: number;
}

export const DEFAULT_TOP_K = 5;
export const DEFAULT_TOP_BUILDS = 5;

export interface GroupCombo {
  group: string;
  /** In slot order. */
  items: OwnedItem[];
  score: number;
  /** The set whose bonus the combo earns, or null. */
  set: string | null;
}

/** An item worn by another hero that the build takes. */
export interface TakenItem {
  fromHeroId: string;
  itemId: string;
}

export interface Build {
  /** `score - current`, in the same mode. */
  gain: number;
  /** `gain / current`, or null when the hero wears nothing that scores. */
  gainRatio: number | null;
  heroId: string;
  /** Score over the best possible build for the hero (1 = perfect). */
  fit: number;
  /** In slot order (Hand, Garment, Hat, Neck, Ring). */
  items: OwnedItem[];
  score: number;
  /** Sets whose bonus the build earns. */
  sets: string[];
  /** Items the build takes from other heroes; unequipping is free. */
  taken: TakenItem[];
}

interface Scored {
  item: OwnedItem;
  score: number;
}

const byScore = (left: Scored, right: Scored): number =>
  right.score - left.score || left.item.id.localeCompare(right.item.id);

const comboKey = (items: readonly OwnedItem[]): string =>
  items.map((item) => item.id).join("|");

const byComboScore = <T extends { items: OwnedItem[]; score: number }>(
  left: T,
  right: T
): number =>
  right.score - left.score ||
  comboKey(left.items).localeCompare(comboKey(right.items));

/** Every combination taking one entry per slot. */
const product = (perSlot: readonly (readonly Scored[])[]): Scored[][] => {
  let combos: Scored[][] = [[]];
  for (const options of perSlot) {
    const next: Scored[][] = [];
    for (const combo of combos) {
      for (const option of options) {
        next.push([...combo, option]);
      }
    }
    combos = next;
  }
  return combos;
};

/** The set a group combo completes, or null. */
const comboSet = (
  items: readonly OwnedItem[],
  group: string
): string | null => {
  const [first] = items;
  if (first === undefined || setById(first.set)?.group !== group) {
    return null;
  }
  return items.every((item) => item.set === first.set) ? first.set : null;
};

/** The best `k` combos for one slot group, set bonuses included. */
export const topGroupCombos = (
  items: readonly OwnedItem[],
  weights: Weights,
  group: string,
  { k = DEFAULT_TOP_K, mode = "current" }: SearchOptions = {}
): GroupCombo[] => {
  const slots = GROUPS.get(group) ?? [];
  const scoredBySlot = slots.map((slot) =>
    items
      .filter((item) => item.slot === slot)
      .map((item): Scored => ({ item, score: itemScore(item, weights, mode) }))
      .toSorted(byScore)
  );
  if (scoredBySlot.some((scored) => scored.length === 0)) {
    return [];
  }

  const pools: Scored[][][] = [
    scoredBySlot.map((scored) => scored.slice(0, k)),
  ];
  const sets = new Set(scoredBySlot.flat().map((scored) => scored.item.set));
  for (const set of sets) {
    const inSet = scoredBySlot.map((scored) =>
      scored.filter((entry) => entry.item.set === set).slice(0, k)
    );
    if (inSet.every((scored) => scored.length > 0)) {
      pools.push(inSet);
    }
  }

  const bonusCache = new Map<string, number>();
  const bonusOf = (set: string): number => {
    let bonus = bonusCache.get(set);
    if (bonus === undefined) {
      bonus = setBonusScore(set, weights);
      bonusCache.set(set, bonus);
    }
    return bonus;
  };

  const combos = new Map<string, GroupCombo>();
  for (const pool of pools) {
    for (const combo of product(pool)) {
      const comboItems = combo.map((entry) => entry.item);
      const key = comboKey(comboItems);
      if (!combos.has(key)) {
        const set = comboSet(comboItems, group);
        let score = set === null ? 0 : bonusOf(set);
        for (const entry of combo) {
          score += entry.score;
        }
        combos.set(key, { group, items: comboItems, score, set });
      }
    }
  }
  return [...combos.values()].toSorted(byComboScore).slice(0, k);
};

interface Pool {
  bonus: number;
  lists: Scored[][];
  seen: Set<string>;
}

interface ComboState {
  /** Ranked again at its true score; its neighbours are already queued. */
  final: boolean;
  /** Index into each slot's list of the pool. */
  indices: number[];
  key: number;
  pool: Pool;
}

/** Ties within this distance count as equal scores. */
const SCORE_EPSILON = 1e-9;

const slotLists = (
  items: readonly OwnedItem[],
  weights: Weights,
  slots: readonly string[],
  mode: StatMode
): Scored[][] =>
  slots.map((slot) =>
    items
      .filter((item) => item.slot === slot)
      .map((item): Scored => ({ item, score: itemScore(item, weights, mode) }))
      .toSorted(byScore)
  );

/** The plain pool, then one pool per set of the group that has an item in every slot. */
const groupPools = (
  scoredBySlot: Scored[][],
  weights: Weights,
  group: string
): Pool[] => {
  const pools: Pool[] = [{ bonus: 0, lists: scoredBySlot, seen: new Set() }];
  for (const set of SETS) {
    if (set.group === group) {
      const lists = scoredBySlot.map((scored) =>
        scored.filter((entry) => entry.item.set === set.id)
      );
      if (lists.every((list) => list.length > 0)) {
        pools.push({
          bonus: setBonusScore(set.id, weights),
          lists,
          seen: new Set(),
        });
      }
    }
  }
  return pools;
};

const entriesOf = (state: ComboState): Scored[] =>
  state.indices.flatMap((index, slot) => {
    const entry = state.pool.lists[slot]?.[index];
    return entry === undefined ? [] : [entry];
  });

const sumOf = (entries: readonly Scored[]): number => {
  let total = 0;
  for (const entry of entries) {
    total += entry.score;
  }
  return total;
};

const enqueue = (
  heap: MaxHeap<ComboState>,
  pool: Pool,
  indices: number[]
): void => {
  const id = indices.join(",");
  if (pool.seen.has(id)) {
    return;
  }
  pool.seen.add(id);
  const state: ComboState = { final: false, indices, key: 0, pool };
  state.key = pool.bonus + sumOf(entriesOf(state));
  heap.push(state);
};

/** Queues the states one step down a single slot's list. */
const expand = (heap: MaxHeap<ComboState>, state: ComboState): void => {
  for (const [slot, index] of state.indices.entries()) {
    if (index + 1 < (state.pool.lists[slot]?.length ?? 0)) {
      const next = [...state.indices];
      next[slot] = index + 1;
      enqueue(heap, state.pool, next);
    }
  }
};

/**
 * The best `k` combos for one slot group, set bonuses included, enumerated best-first: one pool
 * ranks plain item sums, one pool per set ranks that set's items plus its bonus, and a heap
 * walks every pool in score order. Exact like `topGroupCombos`, without building every product,
 * so it stays fast for the large `k` the team search needs.
 */
export const kBestGroupCombos = (
  items: readonly OwnedItem[],
  weights: Weights,
  group: string,
  { k = DEFAULT_TOP_K, mode = "current" }: SearchOptions = {}
): GroupCombo[] => {
  const scoredBySlot = slotLists(items, weights, GROUPS.get(group) ?? [], mode);
  if (k <= 0 || scoredBySlot.some((scored) => scored.length === 0)) {
    return [];
  }
  const pools = groupPools(scoredBySlot, weights, group);
  const bonusBySet = new Map<string, number>();
  const heap = new MaxHeap<ComboState>();
  for (const pool of pools) {
    enqueue(
      heap,
      pool,
      scoredBySlot.map(() => 0)
    );
  }

  const emitted = new Map<string, GroupCombo>();
  let kthScore = Number.NEGATIVE_INFINITY;
  let state = heap.pop();
  while (
    state !== undefined &&
    (emitted.size < k || state.key >= kthScore - SCORE_EPSILON)
  ) {
    if (!state.final) {
      expand(heap, state);
    }
    const entries = entriesOf(state);
    const comboItems = entries.map((entry) => entry.item);
    const key = comboKey(comboItems);
    const set = comboSet(comboItems, group);
    if (set !== null && !bonusBySet.has(set)) {
      bonusBySet.set(set, setBonusScore(set, weights));
    }
    const score =
      sumOf(entries) + (set === null ? 0 : (bonusBySet.get(set) ?? 0));
    if (score < state.key - SCORE_EPSILON) {
      // A whole set with a negative bonus: rank it again at its true score.
      heap.push({ ...state, final: true, key: score });
    } else if (score <= state.key + SCORE_EPSILON && !emitted.has(key)) {
      // A whole set found by the plain pool scores above its key: its set pool ranks it.
      emitted.set(key, { group, items: comboItems, score, set });
      if (emitted.size === k) {
        kthScore = score;
      }
    }
    state = heap.pop();
  }
  return [...emitted.values()].toSorted(byComboScore).slice(0, k);
};

/** The items a hero wears now, in slot order. */
export const currentBuild = (
  heroId: string,
  items: readonly OwnedItem[]
): OwnedItem[] =>
  items
    .filter((item) => item.heroId === heroId)
    .toSorted(
      (left, right) =>
        SLOT_IDS.indexOf(left.slot) - SLOT_IDS.indexOf(right.slot)
    );

const takenFrom = (heroId: string, items: readonly OwnedItem[]): TakenItem[] =>
  items
    .filter((item) => item.heroId !== null && item.heroId !== heroId)
    .map((item) => ({
      fromHeroId: item.heroId ?? "",
      itemId: item.id,
    }));

/**
 * Score, fit, gain and taken items of a full set of items for the hero, under the hero's own
 * weights or the given ones (the team optimizer's encounter-tuned weights).
 */
export const describeBuild = (
  hero: OwnedHero,
  buildItems: readonly OwnedItem[],
  allItems: readonly OwnedItem[],
  mode: StatMode = "current",
  weights: Weights = heroWeights(hero)
): Build => {
  const score = buildScore(buildItems, weights, mode);
  const current = buildScore(currentBuild(hero.id, allItems), weights, mode);
  const gain = score - current;
  return {
    fit: buildFit(score, weights),
    gain,
    gainRatio: current > 0 ? gain / current : null,
    heroId: hero.id,
    items: [...buildItems],
    score,
    sets: activeSets(buildItems),
    taken: takenFrom(hero.id, buildItems),
  };
};

/** The hero's best full builds, best first. Empty when some slot has no item at all. */
export const recommendBuilds = (
  hero: OwnedHero,
  items: readonly OwnedItem[],
  {
    k = DEFAULT_TOP_K,
    mode = "current",
    top = DEFAULT_TOP_BUILDS,
  }: BuildOptions = {}
): Build[] => {
  const weights = heroWeights(hero);
  const groupKeep = Math.max(k, top);
  const perGroup = [...GROUPS.keys()].map((group) =>
    topGroupCombos(items, weights, group, { k: groupKeep, mode })
  );
  let builds: { items: OwnedItem[]; score: number }[] = [
    { items: [], score: 0 },
  ];
  for (const combos of perGroup) {
    const next: { items: OwnedItem[]; score: number }[] = [];
    for (const build of builds) {
      for (const combo of combos) {
        next.push({
          items: [...build.items, ...combo.items],
          score: build.score + combo.score,
        });
      }
    }
    builds = next.toSorted(byComboScore).slice(0, top);
  }
  return builds
    .filter((build) => build.items.length === SLOT_IDS.length)
    .map((build) => describeBuild(hero, build.items, items, mode));
};
