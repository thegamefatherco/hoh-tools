import { heroName } from "@hoh-tools/equipment/data";
import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { Progress } from "@hoh-tools/ui/components/progress";
import type { ReactNode } from "react";

import { formatEmbers, formatFit } from "./format.ts";
import { Embers } from "./icons.tsx";
import { ItemCard } from "./item-card.tsx";

const PERCENT = 100;
const LIST_LIMIT = 30;

const Section = ({
  children,
  count,
  description,
  title,
}: {
  children: ReactNode;
  count: number;
  description: string;
  title: string;
}) => (
  <section aria-label={title} className="flex min-w-0 flex-col gap-2">
    <header className="flex flex-col gap-0.5">
      <h3 className="text-sm font-semibold">
        {title}{" "}
        <span className="text-muted-foreground tabular-nums">({count})</span>
      </h3>
      <p className="text-muted-foreground">{description}</p>
    </header>
    {children}
  </section>
);

const ItemList = ({
  detail,
  mode,
  reviews,
}: {
  detail: (review: ItemReview) => ReactNode;
  mode: StatMode;
  reviews: readonly ItemReview[];
}) => (
  <>
    <ul className="grid gap-2 @7xl:grid-cols-2">
      {reviews.slice(0, LIST_LIMIT).map((review) => (
        <li className="flex" key={review.item.id}>
          <ItemCard className="flex-1" item={review.item} mode={mode}>
            {detail(review)}
          </ItemCard>
        </li>
      ))}
    </ul>
    {reviews.length > LIST_LIMIT && (
      <p className="text-muted-foreground">
        And {reviews.length - LIST_LIMIT} more: see the Inventory tab.
      </p>
    )}
  </>
);

const SellDetail = ({ review }: { review: ItemReview }) => (
  <>
    <Embers embers={review.sellEmbers} />
    {review.bestHeroId !== null && (
      <span className="min-w-0 truncate">
        At best {formatFit(review.fit)} for {heroName(review.bestHeroId)}
      </span>
    )}
  </>
);

const LevellingDetail = ({ review }: { review: ItemReview }) =>
  review.worthLevelling === null ? null : (
    <span className="min-w-0 truncate">
      {heroName(review.worthLevelling.heroId)}:{" "}
      {formatFit(review.worthLevelling.currentFit)} now →{" "}
      {formatFit(review.worthLevelling.potentialFit)} at max
    </span>
  );

const levellingGain = (review: ItemReview): number =>
  (review.worthLevelling?.potentialFit ?? 0) -
  (review.worthLevelling?.currentFit ?? 0);

/** Inventory space, what to sell and what to level up; side by side on wide screens. */
export const ReviewPanel = ({
  mode,
  review,
}: {
  mode: StatMode;
  review: InventoryReview;
}) => {
  const sell = review.items
    .filter((item) => item.verdict === "sell")
    .toSorted((left, right) => left.fit - right.fit);
  const levelling = review.items
    .filter((item) => item.worthLevelling !== null)
    .toSorted((left, right) => levellingGain(right) - levellingGain(left));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <p className="flex justify-between">
          <span>Inventory space</span>
          <span className="text-muted-foreground tabular-nums">
            {review.count} / {review.cap}
          </span>
        </p>
        <Progress
          aria-label="Inventory space"
          value={Math.min(PERCENT, (review.count / review.cap) * PERCENT)}
        />
      </div>
      <div className="grid gap-4 @4xl:grid-cols-2 @4xl:items-start">
        <Section
          count={review.sellCount}
          description={`Not in any hero's top builds or best pieces for their slot, even levelled to max. Selling all returns ${formatEmbers(review.sellEmbers)} embers.`}
          title="Sell candidates"
        >
          <ItemList
            detail={(item) => <SellDetail review={item} />}
            mode={mode}
            reviews={sell}
          />
        </Section>
        <Section
          count={levelling.length}
          description="Levelled to max, these would beat what their best hero wears now."
          title="Worth levelling"
        >
          <ItemList
            detail={(item) => <LevellingDetail review={item} />}
            mode="potential"
            reviews={levelling}
          />
        </Section>
      </div>
    </div>
  );
};
