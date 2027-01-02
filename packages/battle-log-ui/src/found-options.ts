import type { DataTableColumnMeta } from "@hoh-tools/ui/lib/data-table-types";
import type { FacetCounts } from "@hoh-tools/ui/lib/facet-counts";

/** What a value is called, by the id of its column. */
export type OptionLabels = Readonly<Record<string, (value: string) => string>>;

/** The columns in `labels` with every value that some row has as their filter's options, by name. */
export const withFoundOptions = <
  Column extends { id?: string; meta?: DataTableColumnMeta },
>(
  columns: readonly Column[],
  facets: FacetCounts,
  labels: OptionLabels
): Column[] =>
  columns.map((column) => {
    const labelOf = labels[column.id ?? ""];
    return labelOf === undefined
      ? column
      : {
          ...column,
          meta: {
            ...column.meta,
            options: Object.keys(facets[column.id ?? ""] ?? {})
              .map((value) => ({ label: labelOf(value), value }))
              .toSorted((left, right) => left.label.localeCompare(right.label)),
          },
        };
  });
