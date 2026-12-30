import type {
  InventoryReview,
  ItemReview,
  LevellingAdvice,
} from "@hoh-tools/equipment/review";

/** Who the item is levelled for first: a hero in use before one for later. */
const firstAdvice = ({
  worthLevelling,
}: ItemReview): LevellingAdvice | undefined => worthLevelling[0];

/** Fit the first hero gains over what they wear now, once the item is levelled to max. */
export const levellingGain = (review: ItemReview): number => {
  const advice = firstAdvice(review);
  return advice === undefined ? 0 : advice.potentialFit - advice.currentFit;
};

const isForLater = (review: ItemReview): boolean =>
  firstAdvice(review)?.plan !== "inUse";

/** Items for heroes in use first, then the most to gain. */
export const byGain = (left: ItemReview, right: ItemReview): number =>
  Number(isForLater(left)) - Number(isForLater(right)) ||
  levellingGain(right) - levellingGain(left);

/** Items that would beat what a hero wears now: for heroes in use first, most to gain first. */
export const levellingItems = (review: InventoryReview): ItemReview[] =>
  review.items
    .filter(({ worthLevelling }) => worthLevelling.length > 0)
    .toSorted(byGain);

/** The heroes the items are worth levelling for. */
export const levellingHeroIds = (
  reviews: readonly ItemReview[]
): ReadonlySet<string> =>
  new Set(
    reviews.flatMap(({ worthLevelling }) =>
      worthLevelling.map(({ heroId }) => heroId)
    )
  );
