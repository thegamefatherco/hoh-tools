"use client";

import { Button } from "@hoh-tools/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hoh-tools/ui/components/collapsible";
import { DataTableColumnFilter } from "@hoh-tools/ui/components/data-table/data-table-column-filter";
import { DataTableViewOptions } from "@hoh-tools/ui/components/data-table/data-table-view-options";
import type { DataTableInstance } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { Input } from "@hoh-tools/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import type { RowData, SortingState } from "@tanstack/react-table";
import { ChevronDown, X } from "lucide-react";
import type { ReactNode } from "react";

/** An order to pick by name; the one with an empty `sorting` is the order the rows come in. */
export interface SortPreset {
  label: string;
  sorting: SortingState;
}

const HEADER_SORT = "header";

const sortKey = (sorting: SortingState): string =>
  sorting.map(({ desc, id }) => `${id}:${desc ? "desc" : "asc"}`).join(" ");

const SortSelect = <TData extends RowData>({
  presets,
  table,
}: {
  presets: readonly SortPreset[];
  table: DataTableInstance<TData>;
}) => {
  const current = sortKey(table.state.sorting);
  const isPreset = presets.some(({ sorting }) => sortKey(sorting) === current);
  return (
    <NativeSelect
      aria-label="Sort"
      onChange={(event) => {
        const preset = presets.find(
          ({ sorting }) => sortKey(sorting) === event.target.value
        );
        if (preset !== undefined) {
          table.setSorting(preset.sorting);
        }
      }}
      size="sm"
      value={isPreset ? current : HEADER_SORT}
    >
      {!isPreset && (
        <NativeSelectOption value={HEADER_SORT}>By column</NativeSelectOption>
      )}
      {presets.map(({ label, sorting }) => (
        <NativeSelectOption key={label} value={sortKey(sorting)}>
          {label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
};

/** A search box for one column's filter. */
export const DataTableSearch = <TData extends RowData>({
  columnId,
  label,
  placeholder,
  table,
}: {
  columnId: string;
  label: string;
  placeholder: string;
  table: DataTableInstance<TData>;
}) => {
  const column = table.getColumn(columnId);
  const value = column?.getFilterValue();
  return (
    <Input
      aria-label={label}
      className="h-7 w-full @xl:w-56"
      onChange={(event) => {
        column?.setFilterValue(event.target.value || undefined);
      }}
      placeholder={placeholder}
      type="search"
      value={typeof value === "string" ? value : ""}
    />
  );
};

const ColumnFilters = <TData extends RowData>({
  ids,
  table,
}: {
  ids: readonly string[];
  table: DataTableInstance<TData>;
}) =>
  ids.map((id) => {
    const column = table.getColumn(id);
    return column === undefined ? null : (
      <DataTableColumnFilter column={column} key={id} />
    );
  });

/** Search, filters, order and columns of a list: the main filters in view, the others folded away. */
export const DataTableListToolbar = <TData extends RowData>({
  children,
  hasOtherFilters = false,
  mainFilters,
  moreFilters,
  onReset,
  search,
  sorts,
  table,
}: {
  /** The page's own filters, after the main ones. */
  children?: ReactNode;
  /** Whether a filter outside the table is on. */
  hasOtherFilters?: boolean;
  /** Column ids. */
  mainFilters: readonly string[];
  /** Column ids. */
  moreFilters: readonly string[];
  /** Clears the filters outside the table. */
  onReset?: () => void;
  search?: ReactNode;
  sorts: readonly SortPreset[];
  table: DataTableInstance<TData>;
}) => {
  const active = table.state.columnFilters;
  const hiddenCount = active.filter(({ id }) =>
    moreFilters.includes(id)
  ).length;
  return (
    <Collapsible
      aria-label="Filters"
      className="flex flex-col gap-2"
      role="group"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {search}
        <ColumnFilters ids={mainFilters} table={table} />
        {children}
        {moreFilters.length > 0 && (
          <CollapsibleTrigger
            render={<Button className="group" size="sm" variant="ghost" />}
          >
            More filters{hiddenCount > 0 && ` (${hiddenCount})`}
            <ChevronDown
              aria-hidden
              className="transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
            />
          </CollapsibleTrigger>
        )}
        {(active.length > 0 || hasOtherFilters) && (
          <Button
            onClick={() => {
              table.resetColumnFilters(true);
              onReset?.();
            }}
            size="sm"
            variant="ghost"
          >
            <X aria-hidden data-icon="inline-start" />
            Reset filters
          </Button>
        )}
        <div className="flex items-center gap-1.5">
          <SortSelect presets={sorts} table={table} />
          <DataTableViewOptions table={table} />
        </div>
      </div>
      {moreFilters.length > 0 && (
        <CollapsibleContent className="flex flex-wrap items-center gap-1.5">
          <ColumnFilters ids={moreFilters} table={table} />
        </CollapsibleContent>
      )}
    </Collapsible>
  );
};
