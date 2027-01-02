import { DataTableListToolbar } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import type { SortPreset } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import { DataTableVirtual } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import type { RowData } from "@tanstack/react-table";

import type { ListTable } from "./use-list-table.ts";

/** About the height of a row, before it is measured. */
const ROW_HEIGHT = 33;
const NO_FILTERS: readonly string[] = [];

/** A table in an opened battle, with its filters. */
export const DetailTable = <TData extends RowData>({
  filters,
  label,
  list: { isWidened, ref, table },
  sorts,
}: {
  /** Column ids. */
  filters: readonly string[];
  label: string;
  list: ListTable<TData>;
  sorts: readonly SortPreset[];
}) => (
  <div className="flex min-w-0 flex-col gap-2" ref={ref}>
    <DataTableListToolbar
      mainFilters={filters}
      moreFilters={NO_FILTERS}
      sorts={sorts}
      table={table}
    />
    {table.getFilteredRowModel().rows.length === 0 ? (
      <p className="text-muted-foreground py-4 text-center">
        Nothing matches these filters.
      </p>
    ) : (
      <DataTableVirtual
        aria-label={label}
        estimateRowHeight={ROW_HEIGHT}
        isWidened={isWidened}
        table={table}
      />
    )}
  </div>
);
