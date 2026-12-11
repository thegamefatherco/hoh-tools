import { heroName } from "@hoh-tools/equipment/data";
import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { Progress } from "@hoh-tools/ui/components/progress";
import type { ReactNode } from "react";

import { formatEmbers, formatFit } from "./format.ts";
import { ItemSummary } from "./item-summary.tsx";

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
  <section aria-label={title} className="flex flex-col gap-1.5">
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
  <ul className="flex flex-col">
    {reviews.slice(0, LIST_LIMIT).map((review) => (
      <li
        className="border-border flex flex-col gap-0.5 border-b py-1.5 last:border-b-0"
        key={review.item.id}
      >
        <ItemSummary item={review.item} mode={mode} />
        <span className="text-muted-foreground">{detail(review)}</span>
      </li>
    ))}
    {reviews.length > LIST_LIMIT && (
      <li className="text-muted-foreground py-1.5">
        And {reviews.length - LIST_LIMIT} more: see the Inventory tab.
      </li>
    )}
  </ul>
);

/** Inventory space, what to sell and what to level up. */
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
    .toSorted(
      (left, right) =>
        (right.worthLevelling?.potentialFit ?? 0) -
        (right.worthLevelling?.currentFit ?? 0) -
        ((left.worthLevelling?.potentialFit ?? 0) -
          (left.worthLevelling?.currentFit ?? 0))
    );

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
      <Section
        count={review.sellCount}
        description={`Not in any hero's top builds or best pieces for their slot, even levelled to max. Selling all returns ${formatEmbers(review.sellEmbers)} embers.`}
        title="Sell candidates"
      >
        <ItemList
          detail={(item) =>
            `${formatEmbers(item.sellEmbers)} embers${
              item.bestHeroId === null
                ? ""
                : ` · at best ${formatFit(item.fit)} for ${heroName(item.bestHeroId)}`
            }`
          }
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
          detail={(item) =>
            item.worthLevelling === null
              ? ""
              : `${heroName(item.worthLevelling.heroId)}: ${formatFit(item.worthLevelling.currentFit)} now → ${formatFit(item.worthLevelling.potentialFit)} at max`
          }
          mode="potential"
          reviews={levelling}
        />
      </Section>
    </div>
  );
};
