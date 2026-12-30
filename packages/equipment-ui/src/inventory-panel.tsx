import type { ItemReview } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { cn } from "@hoh-tools/ui/lib/utils";
import { ThumbsUp } from "lucide-react";
import { useMemo } from "react";

import { formatFit } from "./format.ts";
import { plannedHeroName } from "./hero-plans.ts";
import { Embers } from "./icons.tsx";
import { INVENTORY_TABLE } from "./item-columns.tsx";
import { ItemTable, ItemToolbar, useItemTable } from "./item-table.tsx";
import type { LockToggles } from "./use-lock-toggles.ts";

const InventoryFooter = ({ review }: { review: ItemReview }) => (
  <>
    {review.bestHeroId !== null && (
      <span className="min-w-0 truncate">
        Best for {plannedHeroName(review.bestHeroId, review.bestHeroPlan)} ·{" "}
        {formatFit(review.fit)}
      </span>
    )}
    {review.thumbsUp && (
      <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
        <ThumbsUp aria-hidden className="size-3" />
        Good fit
      </span>
    )}
    <span
      className={cn(
        "ml-auto flex items-center gap-1",
        review.verdict === "sell" && "text-amber-700 dark:text-amber-400"
      )}
    >
      {review.verdict === "sell" ? (
        <>
          Sell · <Embers embers={review.sellEmbers} />
        </>
      ) : (
        "Keep"
      )}
    </span>
  </>
);

/** Every item, filterable and sortable, with the hero it suits best. */
export const InventoryPanel = ({
  locks,
  mode,
  reviews,
}: {
  /** Lock buttons on the items, when the game can be told. */
  locks: LockToggles | null;
  mode: StatMode;
  reviews: readonly ItemReview[];
}) => {
  const items = useMemo(
    () => reviews.toSorted((left, right) => right.fit - left.fit),
    [reviews]
  );
  const { list, ref } = useItemTable(INVENTORY_TABLE, items);

  return (
    <section
      aria-label="Items"
      className="flex min-w-0 flex-col gap-2"
      ref={ref}
    >
      <ItemToolbar list={list} />
      <ItemTable
        footer={(review) => <InventoryFooter review={review} />}
        label="Items"
        list={list}
        locks={locks}
        mode={mode}
        total={items.length}
      />
    </section>
  );
};
