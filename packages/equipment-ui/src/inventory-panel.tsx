import {
  heroName,
  RARITIES,
  rarityName,
  SETS,
  setName,
  SLOT_IDS,
  slotName,
} from "@hoh-tools/equipment/data";
import type { ItemReview } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { Button } from "@hoh-tools/ui/components/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import { cn } from "@hoh-tools/ui/lib/utils";
import { ThumbsUp } from "lucide-react";
import { useMemo, useState } from "react";

import { formatEmbers, formatFit } from "./format.ts";
import { ItemSummary } from "./item-summary.tsx";

const ALL = "all";
const PAGE_SIZE = 100;

type SortKey = "fit" | "level" | "rarity" | "sell";
type Ownership = "all" | "equipped" | "free";
type Verdict = "all" | "keeper" | "sell";

interface Filters {
  ownership: Ownership;
  rarity: string;
  set: string;
  slot: string;
  sort: SortKey;
  verdict: Verdict;
}

const INITIAL_FILTERS: Filters = {
  ownership: ALL,
  rarity: ALL,
  set: ALL,
  slot: ALL,
  sort: "fit",
  verdict: ALL,
};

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

const matches = (review: ItemReview, filters: Filters): boolean => {
  const { item } = review;
  if (filters.slot !== ALL && item.slot !== filters.slot) {
    return false;
  }
  if (filters.set !== ALL && item.set !== filters.set) {
    return false;
  }
  if (filters.rarity !== ALL && String(item.rarity) !== filters.rarity) {
    return false;
  }
  if (filters.ownership === "equipped" && item.heroId === null) {
    return false;
  }
  if (filters.ownership === "free" && item.heroId !== null) {
    return false;
  }
  return filters.verdict === ALL || review.verdict === filters.verdict;
};

const FilterSelect = ({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (value: string) => void;
  options: readonly { label: string; value: string }[];
  value: string;
}) => (
  <NativeSelect
    aria-label={label}
    onChange={(event) => {
      onChange(event.target.value);
    }}
    size="sm"
    value={value}
  >
    {options.map((option) => (
      <NativeSelectOption key={option.value} value={option.value}>
        {option.label}
      </NativeSelectOption>
    ))}
  </NativeSelect>
);

const SLOT_OPTIONS = [
  { label: "All slots", value: ALL },
  ...SLOT_IDS.map((slot) => ({ label: slotName(slot), value: slot })),
];
const SET_OPTIONS = [
  { label: "All sets", value: ALL },
  ...SETS.map((set) => ({ label: setName(set.id), value: set.id })).toSorted(
    (left, right) => left.label.localeCompare(right.label)
  ),
];
const RARITY_OPTIONS = [
  { label: "All rarities", value: ALL },
  ...RARITIES.map((rarity) => ({
    label: rarityName(rarity.id),
    value: String(rarity.id),
  })).toReversed(),
];
const OWNERSHIP_OPTIONS = [
  { label: "Worn or free", value: ALL },
  { label: "Worn", value: "equipped" },
  { label: "Free", value: "free" },
];
const VERDICT_OPTIONS = [
  { label: "Keep or sell", value: ALL },
  { label: "Keepers", value: "keeper" },
  { label: "Sell candidates", value: "sell" },
];
const SORT_OPTIONS = [
  { label: "Best fit first", value: "fit" },
  { label: "Highest rarity", value: "rarity" },
  { label: "Highest level", value: "level" },
  { label: "Most embers", value: "sell" },
];

/** Every item, filterable and sortable, with the hero it suits best. */
export const InventoryPanel = ({
  mode,
  reviews,
}: {
  mode: StatMode;
  reviews: readonly ItemReview[];
}) => {
  const [filters, setFilters] = useState<Filters>(INITIAL_FILTERS);
  const [shown, setShown] = useState(PAGE_SIZE);

  const visible = useMemo(
    () =>
      reviews
        .filter((review) => matches(review, filters))
        .toSorted(SORTERS[filters.sort]),
    [filters, reviews]
  );

  const update = (patch: Partial<Filters>): void => {
    setFilters((previous) => ({ ...previous, ...patch }));
    setShown(PAGE_SIZE);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        <FilterSelect
          label="Slot"
          onChange={(slot) => {
            update({ slot });
          }}
          options={SLOT_OPTIONS}
          value={filters.slot}
        />
        <FilterSelect
          label="Set"
          onChange={(set) => {
            update({ set });
          }}
          options={SET_OPTIONS}
          value={filters.set}
        />
        <FilterSelect
          label="Rarity"
          onChange={(rarity) => {
            update({ rarity });
          }}
          options={RARITY_OPTIONS}
          value={filters.rarity}
        />
        <FilterSelect
          label="Worn or free"
          onChange={(ownership) => {
            update({ ownership: ownership as Ownership });
          }}
          options={OWNERSHIP_OPTIONS}
          value={filters.ownership}
        />
        <FilterSelect
          label="Verdict"
          onChange={(verdict) => {
            update({ verdict: verdict as Verdict });
          }}
          options={VERDICT_OPTIONS}
          value={filters.verdict}
        />
        <FilterSelect
          label="Sort"
          onChange={(sort) => {
            update({ sort: sort as SortKey });
          }}
          options={SORT_OPTIONS}
          value={filters.sort}
        />
      </div>
      <p className="text-muted-foreground" role="status">
        {visible.length} of {reviews.length} items
      </p>
      <ul aria-label="Items" className="flex flex-col">
        {visible.slice(0, shown).map((review) => (
          <li
            className="border-border flex flex-col gap-0.5 border-b py-1.5 last:border-b-0"
            key={review.item.id}
          >
            <ItemSummary item={review.item} mode={mode} />
            <div className="text-muted-foreground flex flex-wrap items-center gap-x-3">
              {review.bestHeroId !== null && (
                <span>
                  Best for {heroName(review.bestHeroId)} ·{" "}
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
                  "ml-auto",
                  review.verdict === "sell" &&
                    "text-amber-700 dark:text-amber-400"
                )}
              >
                {review.verdict === "sell"
                  ? `Sell · ${formatEmbers(review.sellEmbers)} embers`
                  : "Keep"}
              </span>
            </div>
          </li>
        ))}
      </ul>
      {visible.length > shown && (
        <Button
          onClick={() => {
            setShown((count) => count + PAGE_SIZE);
          }}
          size="sm"
          variant="outline"
        >
          Show {Math.min(PAGE_SIZE, visible.length - shown)} more
        </Button>
      )}
    </div>
  );
};
