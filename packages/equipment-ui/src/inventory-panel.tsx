import type { ItemReview } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { cn } from "@hoh-tools/ui/lib/utils";
import { ThumbsUp } from "lucide-react";
import { useMemo, useState } from "react";

import { matchesItem, NO_ITEM_FILTERS } from "./filters.ts";
import type { ItemFilters, Verdict } from "./filters.ts";
import { formatFit } from "./format.ts";
import { plannedHeroName } from "./hero-plans.ts";
import { Embers } from "./icons.tsx";
import {
  BasicFilters,
  FilterLayout,
  ItemResults,
  OWNERSHIP_OPTIONS,
  SelectFilter,
} from "./item-filters.tsx";
import type { SelectOption } from "./item-filters.tsx";
import { LockButton } from "./lock-button.tsx";
import type { LockToggles } from "./use-lock-toggles.ts";

type SortKey = "fit" | "level" | "rarity" | "sell";

const SORTERS: Record<
  SortKey,
  (left: ItemReview, right: ItemReview) => number
> = {
  fit: (left, right) => right.fit - left.fit,
  level: (left, right) => right.item.level - left.item.level,
  rarity: (left, right) =>
    right.item.rarity - left.item.rarity || right.item.level - left.item.level,
  sell: (left, right) => right.sellEmbers - left.sellEmbers,
};

const VERDICT_OPTIONS: readonly SelectOption<Verdict>[] = [
  { label: "Keep or sell", value: "all" },
  { label: "Keepers", value: "keeper" },
  { label: "Sell candidates", value: "sell" },
];
const SORT_OPTIONS: readonly SelectOption<SortKey>[] = [
  { label: "Best fit first", value: "fit" },
  { label: "Highest rarity", value: "rarity" },
  { label: "Highest level", value: "level" },
  { label: "Most embers", value: "sell" },
];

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
  const [filters, setFilters] = useState<ItemFilters>(NO_ITEM_FILTERS);
  const [sort, setSort] = useState<SortKey>("fit");

  const visible = useMemo(
    () =>
      reviews
        .filter((review) => matchesItem(review, filters))
        .toSorted(SORTERS[sort]),
    [filters, reviews, sort]
  );

  const update = (patch: Partial<ItemFilters>): void => {
    setFilters((previous) => ({ ...previous, ...patch }));
  };

  return (
    <FilterLayout
      filters={
        <BasicFilters filters={filters} onChange={update}>
          <SelectFilter
            label="Worn or free"
            onChange={(ownership) => {
              update({ ownership });
            }}
            options={OWNERSHIP_OPTIONS}
            value={filters.ownership}
          />
          <SelectFilter
            label="Verdict"
            onChange={(verdict) => {
              update({ verdict });
            }}
            options={VERDICT_OPTIONS}
            value={filters.verdict}
          />
          <SelectFilter
            label="Sort"
            onChange={setSort}
            options={SORT_OPTIONS}
            value={sort}
          />
        </BasicFilters>
      }
      label="Items"
    >
      <ItemResults
        footer={(review) => <InventoryFooter review={review} />}
        headerAction={
          locks === null
            ? undefined
            : ({ item }) => <LockButton item={item} locks={locks} />
        }
        mode={mode}
        reviews={visible}
        total={reviews.length}
      />
    </FilterLayout>
  );
};
