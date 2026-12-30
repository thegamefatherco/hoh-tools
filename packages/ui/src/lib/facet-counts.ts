import type { DataTableColumnMeta } from "@hoh-tools/ui/lib/data-table-types";

/** How many rows have each value, by column id: Dice UI's `facets`. */
export type FacetCounts<Id extends string = string> = Record<
  Id,
  Record<string, number>
>;

/** Counts the values a row has in each column; a row can have several in one, or none. */
export const facetCounts = <Row, Id extends string>(
  rows: readonly Row[],
  valuesOf: Readonly<Record<Id, (row: Row) => string | readonly string[]>>
): FacetCounts<Id> => {
  const facets = {} as FacetCounts<Id>;
  for (const id of Object.keys(valuesOf) as Id[]) {
    const counts: Record<string, number> = {};
    for (const row of rows) {
      const values = valuesOf[id](row);
      for (const value of typeof values === "string"
        ? [values]
        : new Set(values)) {
        counts[value] = (counts[value] ?? 0) + 1;
      }
    }
    facets[id] = counts;
  }
  return facets;
};

/** The columns with only the filter options that some row has. */
export const withPresentOptions = <
  Column extends { id?: string; meta?: DataTableColumnMeta },
>(
  columns: readonly Column[],
  facets: FacetCounts
): Column[] =>
  columns.map((column) => {
    const counts = facets[column.id ?? ""];
    const options = column.meta?.options;
    return counts === undefined || options === undefined
      ? column
      : {
          ...column,
          meta: {
            ...column.meta,
            options: options.filter(({ value }) => (counts[value] ?? 0) > 0),
          },
        };
  });
