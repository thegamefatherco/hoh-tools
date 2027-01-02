import { useColumnChoices } from "@hoh-tools/equipment-ui/use-column-choices";
import type { ColumnView } from "@hoh-tools/equipment-ui/use-column-choices";
import type { DataTableInstance } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { useDataTable } from "@hoh-tools/ui/hooks/use-data-table";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import {
  facetCounts,
  withPresentOptions,
} from "@hoh-tools/ui/lib/facet-counts";
import type { ColumnDef, RowData } from "@tanstack/react-table";
import { useMemo } from "react";

import { withFoundOptions } from "./found-options.ts";
import type { OptionLabels } from "./found-options.ts";

const NO_LABELS: OptionLabels = {};

export interface ListTable<TData extends RowData> extends Pick<
  ColumnView,
  "isWidened" | "ref"
> {
  table: DataTableInstance<TData>;
}

/**
 * The table behind a list; its `ref` goes on the element around the toolbar and the table. Define
 * everything but `rows` outside the component, or memoize it. The player's choice of columns is
 * kept under `name`.
 */
export const useListTable = <TData extends RowData>({
  columns,
  getRowId,
  name,
  optionLabels = NO_LABELS,
  pinned,
  rows,
  values,
}: {
  columns: ColumnDef<DataTableFeatures, TData>[];
  getRowId: (row: TData) => string;
  name: string;
  /** For the columns whose options are whatever the rows have. */
  optionLabels?: OptionLabels;
  /** Columns that stay when the table scrolls sideways; the last takes the room that is left. */
  pinned: string[];
  rows: readonly TData[];
  /** What the select filters go by, by column id. */
  values: Readonly<Record<string, (row: TData) => string | readonly string[]>>;
}): ListTable<TData> => {
  const facets = useMemo(() => facetCounts(rows, values), [rows, values]);
  const { isWidened, ref, tableOptions } = useColumnChoices(name, columns);
  const { table } = useDataTable({
    columns: useMemo(
      () =>
        withFoundOptions(
          withPresentOptions(columns, facets),
          facets,
          optionLabels
        ),
      [columns, facets, optionLabels]
    ),
    data: rows,
    facets,
    getRowId,
    initialState: { columnPinning: { end: [], start: pinned } },
    ...tableOptions,
  });
  return { isWidened, ref, table };
};
