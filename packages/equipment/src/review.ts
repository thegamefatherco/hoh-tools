import { currentBuild, DEFAULT_TOP_K, recommendBuilds } from "./builds.ts";
import type { Build, BuildOptions } from "./builds.ts";
/**
 * Which items to keep, sell or level, across every unlocked hero.
 */
import {
  AUTO_EQUIP_MIN_GAIN,
  EQUIPMENT_CAP,
  THUMBS_UP_MIN_FIT,
  heroWeights,
  maxLevel,
  saleEmbers,
} from "./data.ts";
import type { Weights } from "./data.ts";
import type { OwnedHero, OwnedItem } from "./model.ts";
import { bestItemScore, itemScore } from "./score.ts";

/** Why an item is kept. */
export type KeepReason =
  /** In one of a hero's top builds. */
  | "build"
  /** Among a hero's top-K for its slot, levelled to max. */
  | "topSlot"
  /** Worn by a hero. */
  | "equipped"
  /** Locked in the game. */
  | "locked";

export interface LevellingAdvice {
  /** The current piece's fit, as it is now (0 when the slot is empty). */
  currentFit: number;
  heroId: string;
  /** This item's fit levelled to max. */
  potentialFit: number;
}

export interface ItemReview {
  /** Hero the item fits best levelled to max, or null when no hero has weights. */
  bestHeroId: string | null;
  /** Fit for `bestHeroId`, levelled to max. */
  fit: number;
  item: OwnedItem;
  reasons: KeepReason[];
  /** Embers received for selling it as it is. */
  sellEmbers: number;
  /** The game's "thumbs up": `fit >= thumbs_up_min_fit`. */
  thumbsUp: boolean;
  verdict: "keeper" | "sell";
  /** Set when levelling it to max beats `bestHeroId`'s current piece by `auto_equip_min_gain`. */
  worthLevelling: LevellingAdvice | null;
}

export interface InventoryReview {
  /** Top builds per hero id. */
  builds: Record<string, Build[]>;
  cap: number;
  count: number;
  items: ItemReview[];
  /** Items above the cap (0 when under it). */
  overCap: number;
  /** Sell candidates and what selling all of them returns. */
  sellCount: number;
  sellEmbers: number;
}

export interface ReviewOptions extends BuildOptions {
  /** Ids of the items locked in the game. */
  locked?: readonly string[];
  /** Items per hero and slot kept as "topSlot" (levelled to max). */
  slotK?: number;
}

interface HeroContext {
  hero: OwnedHero;
  /** Fit of the hero's current piece per slot, as it is now. */
  currentFit: Map<string, number>;
  weights: Weights;
}

const fitOf = (score: number, best: number): number =>
  best > 0 ? score / best : 0;

const addReason = (
  reasons: Map<string, Set<KeepReason>>,
  itemId: string,
  reason: KeepReason
): void => {
  const set = reasons.get(itemId) ?? new Set<KeepReason>();
  set.add(reason);
  reasons.set(itemId, set);
};

const heroContexts = (
  heroes: readonly OwnedHero[],
  items: readonly OwnedItem[]
): HeroContext[] =>
  heroes
    .map((hero) => ({ hero, weights: heroWeights(hero) }))
    .filter(({ weights }) => Object.keys(weights).length > 0)
    .map(({ hero, weights }) => {
      const currentFit = new Map<string, number>();
      for (const item of currentBuild(hero.id, items)) {
        currentFit.set(
          item.slot,
          fitOf(
            itemScore(item, weights, "current"),
            bestItemScore(weights, item.slot)
          )
        );
      }
      return { currentFit, hero, weights };
    });

/** Marks each hero's top-K items per slot, levelled to max, and returns every item's best hero. */
const rankByPotential = (
  contexts: readonly HeroContext[],
  items: readonly OwnedItem[],
  slotK: number,
  reasons: Map<string, Set<KeepReason>>
): Map<string, { context: HeroContext; fit: number }> => {
  const best = new Map<string, { context: HeroContext; fit: number }>();
  for (const context of contexts) {
    const bySlot = new Map<string, { item: OwnedItem; score: number }[]>();
    for (const item of items) {
      const score = itemScore(item, context.weights, "potential");
      const fit = fitOf(score, bestItemScore(context.weights, item.slot));
      const known = best.get(item.id);
      if (known === undefined || fit > known.fit) {
        best.set(item.id, { context, fit });
      }
      const list = bySlot.get(item.slot) ?? [];
      list.push({ item, score });
      bySlot.set(item.slot, list);
    }
    for (const list of bySlot.values()) {
      const top = list
        .toSorted(
          (left, right) =>
            right.score - left.score ||
            left.item.id.localeCompare(right.item.id)
        )
        .slice(0, slotK);
      for (const { item } of top) {
        addReason(reasons, item.id, "topSlot");
      }
    }
  }
  return best;
};

const levellingAdvice = (
  item: OwnedItem,
  best: { context: HeroContext; fit: number } | undefined
): LevellingAdvice | null => {
  if (best === undefined || item.level >= maxLevel(item.rarity)) {
    return null;
  }
  const currentFit = best.context.currentFit.get(item.slot) ?? 0;
  return best.fit - currentFit >= AUTO_EQUIP_MIN_GAIN
    ? { currentFit, heroId: best.context.hero.id, potentialFit: best.fit }
    : null;
};

/**
 * Reviews every item against every unlocked hero: keepers are in a hero's top builds, in a
 * hero's top-K for their slot levelled to max, worn, or locked; everything else is a sell candidate.
 */
export const reviewInventory = (
  items: readonly OwnedItem[],
  heroes: readonly OwnedHero[],
  { locked = [], slotK = DEFAULT_TOP_K, ...buildOptions }: ReviewOptions = {}
): InventoryReview => {
  const reasons = new Map<string, Set<KeepReason>>();
  const contexts = heroContexts(heroes, items);

  const builds: Record<string, Build[]> = {};
  for (const { hero } of contexts) {
    const heroBuilds = recommendBuilds(hero, items, buildOptions);
    builds[hero.id] = heroBuilds;
    for (const build of heroBuilds) {
      for (const item of build.items) {
        addReason(reasons, item.id, "build");
      }
    }
  }

  const best = rankByPotential(contexts, items, slotK, reasons);
  for (const id of locked) {
    addReason(reasons, id, "locked");
  }

  const reviews = items.map((item): ItemReview => {
    if (item.heroId !== null) {
      addReason(reasons, item.id, "equipped");
    }
    const itemReasons = [...(reasons.get(item.id) ?? [])];
    const itemBest = best.get(item.id);
    const fit = itemBest?.fit ?? 0;
    return {
      bestHeroId: itemBest?.context.hero.id ?? null,
      fit,
      item,
      reasons: itemReasons,
      sellEmbers: saleEmbers(item.rarity, item.level),
      thumbsUp: fit >= THUMBS_UP_MIN_FIT,
      verdict: itemReasons.length > 0 ? "keeper" : "sell",
      worthLevelling: levellingAdvice(item, itemBest),
    };
  });

  let sellCount = 0;
  let sellTotal = 0;
  for (const review of reviews) {
    if (review.verdict === "sell") {
      sellCount += 1;
      sellTotal += review.sellEmbers;
    }
  }

  return {
    builds,
    cap: EQUIPMENT_CAP,
    count: items.length,
    items: reviews,
    overCap: Math.max(0, items.length - EQUIPMENT_CAP),
    sellCount,
    sellEmbers: sellTotal,
  };
};
