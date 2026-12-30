import { itemName } from "@hoh-tools/equipment/data";
import type { InventoryReview, ItemReview } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { Button } from "@hoh-tools/ui/components/button";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import { Progress } from "@hoh-tools/ui/components/progress";
import { useMemo, useState } from "react";

import { matchesSell, NO_SELL_FILTERS } from "./filters.ts";
import type { LevelRange, SellFilters } from "./filters.ts";
import { formatEmbers, formatFit } from "./format.ts";
import { plannedHeroName } from "./hero-plans.ts";
import { Embers } from "./icons.tsx";
import {
  BasicFilters,
  FilterLayout,
  ItemResults,
  ItemsHeader,
  SelectFilter,
} from "./item-filters.tsx";
import type { SelectOption } from "./item-filters.tsx";
import { LockButton } from "./lock-button.tsx";
import { SellDialog } from "./sell-dialog.tsx";
import {
  countHidden,
  SELL_SORTERS,
  sellCandidates,
  stillSellable,
  summarizeSale,
  withChosen,
} from "./sell-model.ts";
import type { SellSort } from "./sell-model.ts";
import type { LockToggles } from "./use-lock-toggles.ts";

const PERCENT = 100;

const LEVEL_OPTIONS: readonly SelectOption<LevelRange>[] = [
  { label: "Any level", value: "all" },
  { label: "Level 1 only", value: "first" },
  { label: "Above level 1", value: "levelled" },
];
const SORT_OPTIONS: readonly SelectOption<SellSort>[] = [
  { label: "Least useful first", value: "value" },
  { label: "Worst fit first", value: "fit" },
  { label: "Most embers", value: "embers" },
  { label: "Lowest rarity", value: "rarity" },
  { label: "Lowest level", value: "level" },
];

/** Selling items, when the game can be told. */
export interface Selling {
  /** Why nothing can be sold right now. */
  blocker: string | null;
  onSell: (reviews: readonly ItemReview[]) => Promise<void>;
}

const NOTHING: ReadonlySet<string> = new Set();

const InventorySpace = ({ review }: { review: InventoryReview }) => (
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
);

const SellFooter = ({ review }: { review: ItemReview }) => (
  <>
    <Embers embers={review.sellEmbers} />
    {review.bestHeroId !== null && (
      <>
        <span className="min-w-0 truncate">
          {plannedHeroName(review.bestHeroId, review.bestHeroPlan)}:{" "}
          {formatFit(review.fit)} at max
        </span>
        <span
          className="tabular-nums"
          title="Items you own for the same slot that suit this hero better, all levelled to max"
        >
          {review.betterOwned} better owned
        </span>
      </>
    )}
  </>
);

const SellBar = ({
  onClear,
  onReview,
  onSelectShown,
  selected,
  visible,
}: {
  onClear: () => void;
  onReview: () => void;
  onSelectShown: () => void;
  selected: readonly ItemReview[];
  visible: readonly ItemReview[];
}) => {
  const hidden = countHidden(selected, visible);
  return (
    <div className="bg-background/95 border-border sticky top-0 z-10 flex flex-wrap items-center gap-2 border p-2 backdrop-blur">
      <span
        className="flex flex-wrap items-center gap-x-2 tabular-nums"
        role="status"
      >
        {selected.length} selected
        {hidden > 0 && (
          <span className="text-amber-700 dark:text-amber-400">
            · {hidden} hidden by filters
          </span>
        )}
        {selected.length > 0 && (
          <Embers embers={summarizeSale(selected).embers} />
        )}
      </span>
      <Button
        className="ml-auto"
        disabled={selected.length - hidden === visible.length}
        onClick={onSelectShown}
        size="sm"
        variant="ghost"
      >
        Select all {visible.length}
      </Button>
      <Button
        disabled={selected.length === 0}
        onClick={onClear}
        size="sm"
        variant="ghost"
      >
        Clear
      </Button>
      <Button
        disabled={selected.length === 0}
        onClick={onReview}
        size="sm"
        variant="destructive"
      >
        Sell…
      </Button>
    </div>
  );
};

/** Items no hero needs, to pick from and sell. */
export const SellPanel = ({
  locks,
  mode,
  review,
  selling,
}: {
  locks: LockToggles | null;
  mode: StatMode;
  review: InventoryReview;
  selling: Selling | null;
}) => {
  const [filters, setFilters] = useState<SellFilters>(NO_SELL_FILTERS);
  const [sort, setSort] = useState<SellSort>("value");
  /** Kept when a filter hides an item, so a selection can be put together from several filters. */
  const [chosen, setChosen] = useState(NOTHING);
  /** The items under review in the dialog; null while it is closed. */
  const [reviewed, setReviewed] = useState<ReadonlySet<string> | null>(null);

  const candidates = useMemo(() => sellCandidates(review), [review]);
  const visible = useMemo(
    () =>
      candidates
        .filter((item) => matchesSell(item, filters))
        .toSorted(SELL_SORTERS[sort]),
    [candidates, filters, sort]
  );
  const selected = useMemo(
    () => stillSellable(chosen, candidates),
    [candidates, chosen]
  );
  const canSell =
    selling !== null && selling.blocker === null && candidates.length > 0;

  const update = (patch: Partial<SellFilters>): void => {
    setFilters((previous) => ({ ...previous, ...patch }));
  };
  const choose = (itemId: string, isChosen: boolean): void => {
    setChosen((current) => {
      const next = new Set(current);
      if (isChosen) {
        next.add(itemId);
      } else {
        next.delete(itemId);
      }
      return next;
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <InventorySpace review={review} />
      <FilterLayout
        filters={
          <BasicFilters filters={filters} onChange={update}>
            <SelectFilter
              label="Level"
              onChange={(level) => {
                update({ level });
              }}
              options={LEVEL_OPTIONS}
              value={filters.level}
            />
            <SelectFilter
              label="Sort"
              onChange={setSort}
              options={SORT_OPTIONS}
              value={sort}
            />
          </BasicFilters>
        }
        label="Sell candidates"
      >
        <ItemsHeader
          description={`Not worn, not locked, and not in the top builds or best pieces of any hero in use or for later, even levelled to max. Selling all returns ${formatEmbers(summarizeSale(candidates).embers)} embers.`}
          title="Sell candidates"
        />
        {selling !== null && selling.blocker !== null && (
          <p className="text-amber-700 dark:text-amber-400">
            {selling.blocker}
          </p>
        )}
        {canSell && (
          <SellBar
            onClear={() => {
              setChosen(NOTHING);
            }}
            onReview={() => {
              setReviewed(new Set(selected.map(({ item }) => item.id)));
            }}
            onSelectShown={() => {
              setChosen((current) => withChosen(current, visible));
            }}
            selected={selected}
            visible={visible}
          />
        )}
        <ItemResults
          emptyText="Nothing to sell: every item is worth keeping."
          footer={(item) => <SellFooter review={item} />}
          headerAction={
            locks === null && !canSell
              ? undefined
              : ({ item }) => (
                  <span className="flex items-center gap-1.5">
                    {locks !== null && <LockButton item={item} locks={locks} />}
                    {canSell && (
                      <Checkbox
                        aria-label={`Select ${itemName(item.set, item.slot)} to sell`}
                        checked={chosen.has(item.id)}
                        onCheckedChange={(checked) => {
                          choose(item.id, checked);
                        }}
                      />
                    )}
                  </span>
                )
          }
          mode={mode}
          reviews={visible}
          total={candidates.length}
        />
      </FilterLayout>
      {canSell && reviewed !== null && (
        <SellDialog
          candidates={candidates}
          chosen={reviewed}
          onClose={() => {
            setReviewed(null);
          }}
          onSell={async (reviews) => {
            await selling.onSell(reviews);
            setReviewed(null);
            setChosen(NOTHING);
          }}
        />
      )}
    </div>
  );
};
