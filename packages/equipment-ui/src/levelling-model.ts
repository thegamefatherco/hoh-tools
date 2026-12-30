import { maxLevel } from "@hoh-tools/equipment/data";
import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";

/** Fit gained over what the hero wears now, once the item is levelled to max. */
export const levellingGain = ({ worthLevelling }: ItemReview): number =>
  worthLevelling === null
    ? 0
    : worthLevelling.potentialFit - worthLevelling.currentFit;

const levelsToMax = ({ item }: ItemReview): number =>
  maxLevel(item.rarity) - item.level;

/** Items that would beat what their best hero wears now, most to gain first. */
export const levellingItems = (review: InventoryReview): ItemReview[] =>
  review.items
    .filter((item) => item.worthLevelling !== null)
    .toSorted((left, right) => levellingGain(right) - levellingGain(left));

/** The heroes the items are worth levelling for. */
export const levellingHeroIds = (
  reviews: readonly ItemReview[]
): ReadonlySet<string> =>
  new Set(
    reviews.flatMap(({ worthLevelling }) =>
      worthLevelling === null ? [] : [worthLevelling.heroId]
    )
  );

export type LevellingSort = "fit" | "gain" | "levels" | "rarity";

/** Ties keep the order of the items: most to gain first. */
export const LEVELLING_SORTERS: Readonly<
  Record<LevellingSort, (left: ItemReview, right: ItemReview) => number>
> = {
  fit: (left, right) => right.fit - left.fit,
  gain: (left, right) => levellingGain(right) - levellingGain(left),
  levels: (left, right) => levelsToMax(left) - levelsToMax(right),
  rarity: (left, right) => right.item.rarity - left.item.rarity,
};
