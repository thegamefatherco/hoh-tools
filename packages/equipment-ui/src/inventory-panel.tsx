import {
  heroName,
  RARITIES,
  rarityName,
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
import type { ReactNode } from "react";
import { useMemo, useState } from "react";

import { matchesItem, NO_ITEM_FILTERS } from "./filters.ts";
import type { ItemFilters, Ownership, Verdict } from "./filters.ts";
import { formatFit } from "./format.ts";
import { Embers, SlotIcon } from "./icons.tsx";
import { ItemCard, rarityClass } from "./item-card.tsx";
import { LockButton } from "./lock-button.tsx";
import { MultiToggle } from "./multi-toggle.tsx";
import type { MultiToggleOption } from "./multi-toggle.tsx";
import { SetPicker } from "./set-picker.tsx";
import type { LockToggles } from "./use-lock-toggles.ts";

const PAGE_SIZE = 100;
const SLOT_ICON_SIZE = 18;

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

const SLOT_OPTIONS: readonly MultiToggleOption<string>[] = SLOT_IDS.map(
  (slot) => ({
    icon: <SlotIcon size={SLOT_ICON_SIZE} slot={slot} />,
    label: slotName(slot),
    value: slot,
  })
);
const RARITY_OPTIONS: readonly MultiToggleOption<number>[] = RARITIES.map(
  (rarity) => ({
    label: rarityName(rarity.id),
    labelClassName: rarityClass(rarity.id),
    value: rarity.id,
  })
).toReversed();

const SelectFilter = ({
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

const OWNERSHIP_OPTIONS = [
  { label: "Worn or free", value: "all" },
  { label: "Worn", value: "equipped" },
  { label: "Free", value: "free" },
];
const VERDICT_OPTIONS = [
  { label: "Keep or sell", value: "all" },
  { label: "Keepers", value: "keeper" },
  { label: "Sell candidates", value: "sell" },
];
const SORT_OPTIONS = [
  { label: "Best fit first", value: "fit" },
  { label: "Highest rarity", value: "rarity" },
  { label: "Highest level", value: "level" },
  { label: "Most embers", value: "sell" },
];

const Field = ({ children, label }: { children: ReactNode; label: string }) => (
  <div className="flex flex-col gap-1">
    <span className="text-muted-foreground font-medium">{label}</span>
    {children}
  </div>
);

const InventoryFooter = ({ review }: { review: ItemReview }) => (
  <>
    {review.bestHeroId !== null && (
      <span className="min-w-0 truncate">
        Best for {heroName(review.bestHeroId)} · {formatFit(review.fit)}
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
  const [shown, setShown] = useState(PAGE_SIZE);

  const visible = useMemo(
    () =>
      reviews
        .filter((review) => matchesItem(review, filters))
        .toSorted(SORTERS[sort]),
    [filters, reviews, sort]
  );

  const update = (patch: Partial<ItemFilters>): void => {
    setFilters((previous) => ({ ...previous, ...patch }));
    setShown(PAGE_SIZE);
  };

  return (
    <div className="flex flex-col gap-3 @4xl:grid @4xl:grid-cols-[18rem_minmax(0,1fr)] @4xl:items-start @4xl:gap-4">
      <aside
        aria-label="Filters"
        className="flex flex-col gap-2.5 @4xl:sticky @4xl:top-3"
      >
        <div className="flex flex-wrap gap-x-4 gap-y-2.5 @4xl:flex-col">
          <Field label="Slot">
            <MultiToggle
              iconOnly
              label="Slot"
              onChange={(slots) => {
                update({ slots });
              }}
              options={SLOT_OPTIONS}
              value={filters.slots}
            />
          </Field>
          <Field label="Rarity">
            <MultiToggle
              label="Rarity"
              onChange={(rarities) => {
                update({ rarities });
              }}
              options={RARITY_OPTIONS}
              value={filters.rarities}
            />
          </Field>
        </div>
        <Field label="Set">
          <SetPicker
            onChange={(sets) => {
              update({ sets });
            }}
            value={filters.sets}
          />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          <SelectFilter
            label="Worn or free"
            onChange={(ownership) => {
              update({ ownership: ownership as Ownership });
            }}
            options={OWNERSHIP_OPTIONS}
            value={filters.ownership}
          />
          <SelectFilter
            label="Verdict"
            onChange={(verdict) => {
              update({ verdict: verdict as Verdict });
            }}
            options={VERDICT_OPTIONS}
            value={filters.verdict}
          />
          <SelectFilter
            label="Sort"
            onChange={(next) => {
              setSort(next as SortKey);
              setShown(PAGE_SIZE);
            }}
            options={SORT_OPTIONS}
            value={sort}
          />
        </div>
      </aside>
      <section aria-label="Items" className="flex min-w-0 flex-col gap-2">
        <p className="text-muted-foreground" role="status">
          {visible.length} of {reviews.length} items
        </p>
        {visible.length === 0 && (
          <p className="text-muted-foreground py-4 text-center">
            No item matches these filters.
          </p>
        )}
        <ul className="grid gap-2 @xl:grid-cols-2 @5xl:grid-cols-3 @7xl:grid-cols-4">
          {visible.slice(0, shown).map((review) => (
            <li className="flex" key={review.item.id}>
              <ItemCard
                className="flex-1"
                headerAction={
                  locks === null ? undefined : (
                    <LockButton item={review.item} locks={locks} />
                  )
                }
                item={review.item}
                mode={mode}
              >
                <InventoryFooter review={review} />
              </ItemCard>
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
      </section>
    </div>
  );
};
