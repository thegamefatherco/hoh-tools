import { currentBuild, DEFAULT_TOP_K, recommendBuilds } from "./builds.ts";
import type { Build, BuildOptions } from "./builds.ts";
/**
 * Which items to keep, sell or level, for the heroes the player uses or may use later.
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
import {
  NO_PLAN_OVERRIDES,
  automaticPlan,
  heroWorth,
  strongestOf,
} from "./relevance.ts";
import type { HeroPlan, PlanOverrides } from "./relevance.ts";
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
  plan: HeroPlan;
  /** This item's fit levelled to max. */
  potentialFit: number;
}

export interface ItemReview {
  /**
   * The hero the item is worth most to, levelled to max: strong heroes count for more. Null when
   * no hero has weights.
   */
  bestHeroId: string | null;
  bestHeroPlan: HeroPlan | null;
  /** Owned items for the same slot that suit `bestHeroId` better, all levelled to max. */
  betterOwned: number;
  /** Fit for `bestHeroId`, levelled to max. */
  fit: number;
  item: OwnedItem;
  reasons: KeepReason[];
  /** Embers received for selling it as it is. */
  sellEmbers: number;
  /** The game's "thumbs up": `fit >= thumbs_up_min_fit`. */
  thumbsUp: boolean;
  /** `fit` × how much `bestHeroId` counts. Unlike a fit, it compares items across heroes. */
  value: number;
  verdict: "keeper" | "sell";
  /**
   * Heroes whose current piece it beats by `auto_equip_min_gain` once levelled to max: at most
   * one per plan, heroes in use first. Empty for sell candidates.
   */
  worthLevelling: LevellingAdvice[];
}

export interface InventoryReview {
  /** Top builds per hero id. */
  builds: Record<string, Build[]>;
  cap: number;
  count: number;
  items: ItemReview[];
  /** Items above the cap (0 when under it). */
  overCap: number;
  /** What each hero with weights is kept items for, the player's overrides included. */
  plans: Record<string, HeroPlan>;
  /** Sell candidates and what selling all of them returns. */
  sellCount: number;
  sellEmbers: number;
}

export interface ReviewOptions extends BuildOptions {
  /** Ids of the items locked in the game. */
  locked?: readonly string[];
  /** The player's own plans for heroes. */
  plans?: PlanOverrides;
  /** Items per hero and slot kept as "topSlot" (levelled to max). */
  slotK?: number;
}

interface HeroContext {
  /** Fit of the hero's current piece per slot, as it is now. */
  currentFit: Map<string, number>;
  hero: OwnedHero;
  plan: HeroPlan;
  weights: Weights;
  worth: number;
}

/** What an item levelled to max does for one hero. */
interface ItemUse {
  /** Owned items for the slot that suit the hero better. */
  better: number;
  context: HeroContext;
  fit: number;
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
  items: readonly OwnedItem[],
  overrides: PlanOverrides
): HeroContext[] => {
  const strongest = strongestOf(heroes);
  return heroes
    .map((hero) => ({ hero, weights: heroWeights(hero) }))
    .filter(({ weights }) => Object.keys(weights).length > 0)
    .map(({ hero, weights }) => {
      const worn = currentBuild(hero.id, items);
      const currentFit = new Map<string, number>();
      for (const item of worn) {
        currentFit.set(
          item.slot,
          fitOf(
            itemScore(item, weights, "current"),
            bestItemScore(weights, item.slot)
          )
        );
      }
      return {
        currentFit,
        hero,
        plan: overrides[hero.id] ?? automaticPlan(hero, worn.length > 0),
        weights,
        worth: heroWorth(hero, strongest),
      };
    });
};

/**
 * The heroes items are kept for. All of them when none is in use or for later, as otherwise a
 * new player's whole inventory would be for sale.
 */
const relevantContexts = (contexts: readonly HeroContext[]): HeroContext[] => {
  const relevant = contexts.filter(({ plan }) => plan !== "unlikely");
  return relevant.length > 0 ? relevant : [...contexts];
};

/** What every item does for each hero, levelled to max. */
const itemUses = (
  contexts: readonly HeroContext[],
  items: readonly OwnedItem[]
): Map<string, ItemUse[]> => {
  const uses = new Map<string, ItemUse[]>(items.map(({ id }) => [id, []]));
  for (const context of contexts) {
    const bySlot = new Map<string, { item: OwnedItem; score: number }[]>();
    for (const item of items) {
      const list = bySlot.get(item.slot) ?? [];
      list.push({ item, score: itemScore(item, context.weights, "potential") });
      bySlot.set(item.slot, list);
    }
    for (const [slot, list] of bySlot) {
      const best = bestItemScore(context.weights, slot);
      const ranked = list.toSorted(
        (left, right) =>
          right.score - left.score || left.item.id.localeCompare(right.item.id)
      );
      for (const [better, { item, score }] of ranked.entries()) {
        uses.get(item.id)?.push({ better, context, fit: fitOf(score, best) });
      }
    }
  }
  return uses;
};

const valueOf = ({ context, fit }: ItemUse): number => context.worth * fit;

const mostValuable = (uses: readonly ItemUse[]): ItemUse | undefined => {
  let best: ItemUse | undefined;
  for (const use of uses) {
    if (best === undefined || valueOf(use) > valueOf(best)) {
      best = use;
    }
  }
  return best;
};

const PLAN_ORDER: readonly HeroPlan[] = ["inUse", "later", "unlikely"];

/** The heroes to level the item for: its wearer, or else those it is a top piece for. */
const levellingAdvice = (
  item: OwnedItem,
  uses: readonly ItemUse[],
  slotK: number
): LevellingAdvice[] => {
  if (item.level >= maxLevel(item.rarity)) {
    return [];
  }
  const gainOf = ({ context, fit }: ItemUse): number =>
    fit - (context.currentFit.get(item.slot) ?? 0);
  const isFor = ({ better, context }: ItemUse): boolean =>
    item.heroId === null ? better < slotK : context.hero.id === item.heroId;
  const candidates = uses
    .filter((use) => isFor(use) && gainOf(use) >= AUTO_EQUIP_MIN_GAIN)
    .toSorted(
      (left, right) =>
        right.context.worth * gainOf(right) - left.context.worth * gainOf(left)
    );
  return PLAN_ORDER.flatMap((plan) => {
    const use = candidates.find(({ context }) => context.plan === plan);
    return use === undefined
      ? []
      : [
          {
            currentFit: use.context.currentFit.get(item.slot) ?? 0,
            heroId: use.context.hero.id,
            plan,
            potentialFit: use.fit,
          },
        ];
  });
};

/**
 * Reviews every item against the heroes in use or for later: keepers are in such a hero's top
 * builds, in their top-K for the slot levelled to max, worn, or locked; everything else is a sell
 * candidate.
 */
export const reviewInventory = (
  items: readonly OwnedItem[],
  heroes: readonly OwnedHero[],
  {
    locked = [],
    plans = NO_PLAN_OVERRIDES,
    slotK = DEFAULT_TOP_K,
    ...buildOptions
  }: ReviewOptions = {}
): InventoryReview => {
  const reasons = new Map<string, Set<KeepReason>>();
  const contexts = heroContexts(heroes, items, plans);
  const relevant = relevantContexts(contexts);

  const builds: Record<string, Build[]> = {};
  for (const { hero } of contexts) {
    builds[hero.id] = recommendBuilds(hero, items, buildOptions);
  }
  for (const { hero } of relevant) {
    for (const build of builds[hero.id] ?? []) {
      for (const item of build.items) {
        addReason(reasons, item.id, "build");
      }
    }
  }

  const uses = itemUses(relevant, items);
  for (const [itemId, list] of uses) {
    if (list.some(({ better }) => better < slotK)) {
      addReason(reasons, itemId, "topSlot");
    }
  }
  for (const id of locked) {
    addReason(reasons, id, "locked");
  }

  const reviews = items.map((item): ItemReview => {
    if (item.heroId !== null) {
      addReason(reasons, item.id, "equipped");
    }
    const itemReasons = [...(reasons.get(item.id) ?? [])];
    const itemUseList = uses.get(item.id) ?? [];
    const best = mostValuable(itemUseList);
    const fit = best?.fit ?? 0;
    return {
      bestHeroId: best?.context.hero.id ?? null,
      bestHeroPlan: best?.context.plan ?? null,
      betterOwned: best?.better ?? 0,
      fit,
      item,
      reasons: itemReasons,
      sellEmbers: saleEmbers(item.rarity, item.level),
      thumbsUp: fit >= THUMBS_UP_MIN_FIT,
      value: best === undefined ? 0 : valueOf(best),
      verdict: itemReasons.length > 0 ? "keeper" : "sell",
      worthLevelling: levellingAdvice(item, itemUseList, slotK),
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
    plans: Object.fromEntries(
      contexts.map(({ hero, plan }) => [hero.id, plan])
    ),
    sellCount,
    sellEmbers: sellTotal,
  };
};
