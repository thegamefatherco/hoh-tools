import {
  RARITIES,
  rarityName,
  SLOT_IDS,
  slotName,
} from "@hoh-tools/equipment/data";
import type { ItemReview } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import { VirtualList } from "@hoh-tools/ui/components/virtual-list";
import type { ReactNode } from "react";

import type { BasicItemFilters, Ownership } from "./filters.ts";
import { SlotIcon } from "./icons.tsx";
import { ItemCard, rarityClass } from "./item-card.tsx";
import { MultiToggle } from "./multi-toggle.tsx";
import type { MultiToggleOption } from "./multi-toggle.tsx";
import { SetPicker } from "./set-picker.tsx";

/** About the height of an item card, before it is measured. */
const ROW_HEIGHT = 160;
const SLOT_ICON_SIZE = 18;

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

export interface SelectOption<T extends string> {
  label: string;
  value: T;
}

export const OWNERSHIP_OPTIONS: readonly SelectOption<Ownership>[] = [
  { label: "Worn or free", value: "all" },
  { label: "Worn", value: "equipped" },
  { label: "Free", value: "free" },
];

export const SelectFilter = <T extends string>({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  value: T;
}) => (
  <NativeSelect
    aria-label={label}
    onChange={(event) => {
      const chosen = options.find(
        (option) => option.value === event.target.value
      );
      if (chosen !== undefined) {
        onChange(chosen.value);
      }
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

export const Field = ({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) => (
  <div className="flex flex-col gap-1">
    <span className="text-muted-foreground font-medium">{label}</span>
    {children}
  </div>
);

/** Slot, rarity and set, then the page's own selects as `children` and wider fields as `extra`. */
export const BasicFilters = ({
  children,
  extra,
  filters,
  onChange,
}: {
  children: ReactNode;
  extra?: ReactNode;
  filters: BasicItemFilters;
  onChange: (patch: Partial<BasicItemFilters>) => void;
}) => (
  <>
    <div className="flex flex-wrap gap-x-4 gap-y-2.5 @4xl:flex-col">
      <Field label="Slot">
        <MultiToggle
          iconOnly
          label="Slot"
          onChange={(slots) => {
            onChange({ slots });
          }}
          options={SLOT_OPTIONS}
          value={filters.slots}
        />
      </Field>
      <Field label="Rarity">
        <MultiToggle
          label="Rarity"
          onChange={(rarities) => {
            onChange({ rarities });
          }}
          options={RARITY_OPTIONS}
          value={filters.rarities}
        />
      </Field>
    </div>
    <Field label="Set">
      <SetPicker
        onChange={(sets) => {
          onChange({ sets });
        }}
        value={filters.sets}
      />
    </Field>
    {extra}
    <div className="flex flex-wrap gap-1.5">{children}</div>
  </>
);

/** What the page's items are, above the list. */
export const ItemsHeader = ({
  description,
  title,
}: {
  description: string;
  title: string;
}) => (
  <header className="flex flex-col gap-0.5">
    <h3 className="text-sm font-semibold">{title}</h3>
    <p className="text-muted-foreground">{description}</p>
  </header>
);

/** Filters above the items, or beside them on wide screens. */
export const FilterLayout = ({
  children,
  filters,
  label,
}: {
  children: ReactNode;
  filters: ReactNode;
  /** Names the items' section. */
  label: string;
}) => (
  <div className="flex flex-col gap-3 @4xl:grid @4xl:grid-cols-[18rem_minmax(0,1fr)] @4xl:items-start @4xl:gap-4">
    <aside
      aria-label="Filters"
      className="flex flex-col gap-2.5 @4xl:sticky @4xl:top-3"
    >
      {filters}
    </aside>
    <section aria-label={label} className="flex min-w-0 flex-col gap-2">
      {children}
    </section>
  </div>
);

const NO_MATCH = "No item matches these filters.";

const itemIdOf = (review: ItemReview): string => review.item.id;

/** How many items the filters let through, and their cards. */
export const ItemResults = ({
  emptyText = NO_MATCH,
  footer,
  headerAction,
  mode,
  reviews,
  total,
}: {
  /** Shown when there is nothing to filter in the first place. */
  emptyText?: string;
  footer: (review: ItemReview) => ReactNode;
  headerAction?: (review: ItemReview) => ReactNode;
  mode: StatMode;
  /** The items to show. Memoize them: the list keeps measured heights by them. */
  reviews: readonly ItemReview[];
  /** Items before the filters. */
  total: number;
}) => (
  <>
    <p className="text-muted-foreground" role="status">
      {reviews.length} of {total} items
    </p>
    {reviews.length === 0 && (
      <p className="text-muted-foreground py-4 text-center">
        {total === 0 ? emptyText : NO_MATCH}
      </p>
    )}
    <VirtualList
      className="grid gap-2 @xl:grid-cols-2 @5xl:grid-cols-3 @7xl:grid-cols-4"
      estimateRowHeight={ROW_HEIGHT}
      getKey={itemIdOf}
      itemClassName="flex"
      items={reviews}
      renderItem={(review) => (
        <ItemCard
          className="flex-1"
          headerAction={headerAction?.(review)}
          item={review.item}
          mode={mode}
        >
          {footer(review)}
        </ItemCard>
      )}
    />
  </>
);
