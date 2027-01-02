import type { ItemReview } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import {
  DataTableListToolbar,
  DataTableSearch,
} from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import { DataTableVirtual } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import type { DataTableInstance } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { Empty, EmptyHeader, EmptyTitle } from "@hoh-tools/ui/components/empty";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import { NoMatches } from "@hoh-tools/ui/components/no-matches";
import { useDataTable } from "@hoh-tools/ui/hooks/use-data-table";
import {
  facetCounts,
  withPresentOptions,
} from "@hoh-tools/ui/lib/facet-counts";
import { useMemo } from "react";
import type { ReactNode } from "react";

import { ItemCard } from "./item-card.tsx";
import { ItemTableContext } from "./item-columns.tsx";
import type { ItemSelection, ItemTableSetup } from "./item-columns.tsx";
import { ITEM_VALUES } from "./item-rows.ts";
import { SetPicker } from "./set-picker.tsx";
import { useColumnChoices } from "./use-column-choices.ts";
import type { ColumnView } from "./use-column-choices.ts";
import type { LockToggles } from "./use-lock-toggles.ts";

/** About the height of a row, before it is measured. */
const ROW_HEIGHT = 41;
const NO_MATCH = "No item matches these filters.";

/** Pinned when the table scrolls sideways. */
const INITIAL_STATE = {
  columnPinning: { end: [], start: ["expand", "item"] },
};

export type ItemTableInstance = DataTableInstance<ItemReview>;

export interface ItemList extends Pick<ColumnView, "isWidened"> {
  setup: ItemTableSetup;
  table: ItemTableInstance;
}

export interface SelectOption<T extends string> {
  label: string;
  value: T;
}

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

/** What the page's items are, above the list. */
export const ItemsHeader = ({
  description,
  title,
}: {
  description: string;
  title: string;
}) => (
  <header className="flex flex-col gap-1">
    <h2 className="text-base font-semibold">{title}</h2>
    <p className="text-muted-foreground">{description}</p>
  </header>
);

const itemIdOf = ({ item }: ItemReview): string => item.id;

/**
 * The table behind an item list; its `ref` goes on the element around the toolbar and the table.
 * Memoize `reviews`; they keep their order until one is picked.
 */
export const useItemTable = (
  setup: ItemTableSetup,
  reviews: readonly ItemReview[]
): { list: ItemList; ref: ColumnView["ref"] } => {
  const { columns, name } = setup;
  const { isWidened, ref, tableOptions } = useColumnChoices(name, columns);
  const facets = useMemo(() => facetCounts(reviews, ITEM_VALUES), [reviews]);
  const { table } = useDataTable({
    columns: useMemo(
      () => withPresentOptions(columns, facets),
      [columns, facets]
    ),
    data: reviews,
    facets,
    getRowId: itemIdOf,
    initialState: INITIAL_STATE,
    ...tableOptions,
  });
  return { list: { isWidened, setup, table }, ref };
};

/** Search, filters, order and columns of an item list; `children` are filters that work outside the table. */
export const ItemToolbar = ({
  children,
  hasOtherFilters,
  list: { setup, table },
  onReset,
}: {
  children?: ReactNode;
  hasOtherFilters?: boolean;
  list: ItemList;
  onReset?: () => void;
}) => {
  const set = table.getColumn("set");
  const sets = set?.getFilterValue();
  return (
    <DataTableListToolbar
      hasOtherFilters={hasOtherFilters}
      mainFilters={setup.mainFilters}
      moreFilters={setup.moreFilters}
      onReset={onReset}
      search={
        <DataTableSearch
          columnId="search"
          label="Search items"
          placeholder="Search: name, stat or hero"
          table={table}
        />
      }
      sorts={setup.sorts}
      table={table}
    >
      <div className="w-full @xl:w-56">
        <SetPicker
          onChange={(next) => {
            set?.setFilterValue(next.length > 0 ? next : undefined);
          }}
          value={Array.isArray(sets) ? sets : []}
        />
      </div>
      {children}
    </DataTableListToolbar>
  );
};

/** Why the table isn't there: nothing to list, or nothing the filters let through. */
const NothingListed = ({
  emptyText,
  onReset,
  total,
}: {
  emptyText: string;
  onReset: () => void;
  total: number;
}) =>
  total === 0 ? (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{emptyText}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  ) : (
    <NoMatches onReset={onReset}>{NO_MATCH}</NoMatches>
  );

/** How many items the filters let through, and their table; a row opens to the item's card. */
export const ItemTable = ({
  emptyText = NO_MATCH,
  footer,
  headerTop,
  label,
  list: { isWidened, table },
  locks,
  mode,
  onReset,
  selection = null,
  total,
}: {
  /** Shown when there is nothing to filter in the first place. */
  emptyText?: string;
  /** The bottom of an item's card. */
  footer: (review: ItemReview) => ReactNode;
  /** Height of what sticks above the table, in pixels. */
  headerTop?: number;
  label: string;
  list: ItemList;
  /** Lock buttons on the items, when the game can be told. */
  locks: LockToggles | null;
  mode: StatMode;
  /** Clears the filters outside the table. */
  onReset?: () => void;
  selection?: ItemSelection | null;
  /** Items before the filters. */
  total: number;
}) => {
  const count = table.getFilteredRowModel().rows.length;
  const context = useMemo(
    () => ({ locks, mode, selection }),
    [locks, mode, selection]
  );
  return (
    <>
      <p className="text-muted-foreground" role="status">
        {count} of {total} items
      </p>
      {count === 0 ? (
        <NothingListed
          emptyText={emptyText}
          onReset={() => {
            table.resetColumnFilters(true);
            onReset?.();
          }}
          total={total}
        />
      ) : (
        <ItemTableContext.Provider value={context}>
          <DataTableVirtual
            aria-label={label}
            estimateRowHeight={ROW_HEIGHT}
            headerTop={headerTop}
            isWidened={isWidened}
            renderDetail={(review) => (
              <ItemCard className="max-w-md" item={review.item} mode={mode}>
                {footer(review)}
              </ItemCard>
            )}
            table={table}
          />
        </ItemTableContext.Provider>
      )}
    </>
  );
};
