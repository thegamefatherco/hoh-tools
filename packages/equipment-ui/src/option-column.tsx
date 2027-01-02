/** Columns for values that come from a list of options: the ones the dropdown filters have too. */
import { ONLY_WHEN_CHOSEN } from "@hoh-tools/ui/lib/column-choices";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import type { ColumnDef, RowData } from "@tanstack/react-table";

import { TextHeader } from "./column-header.tsx";
import type { FilterOptions } from "./filter-options.tsx";

/** The options a row has, with their icons. */
const OptionCell = ({
  options,
  value,
}: {
  options: FilterOptions;
  value: string | readonly string[];
}) => {
  const values = typeof value === "string" ? [value] : value;
  return (
    <span className="flex min-w-0 flex-col">
      {options
        .filter((option) => values.includes(option.value))
        .map(({ icon: OptionIcon, label, value: id }) => (
          <span className="flex min-w-0 items-center gap-1.5" key={id}>
            {OptionIcon !== undefined && <OptionIcon />}
            <span className="truncate">{label}</span>
          </span>
        ))}
    </span>
  );
};

/** A column to filter by. Without `showFrom` it only shows once the player picks it from the View menu. */
export const optionColumn = <TData extends RowData>({
  accessorFn,
  id,
  label,
  options,
  showFrom = ONLY_WHEN_CHOSEN,
  size,
  ...column
}: Pick<
  ColumnDef<DataTableFeatures, TData>,
  "cell" | "enableSorting" | "filterFn" | "sortFn"
> & {
  accessorFn: (row: TData) => string | readonly string[];
  id: string;
  label: string;
  options: FilterOptions;
  /** How wide the table must be to show it by itself, in pixels. */
  showFrom?: number;
  /** In pixels. */
  size: number;
}): ColumnDef<DataTableFeatures, TData> => {
  const labels = new Map(options.map((option) => [option.value, option.label]));
  const labelOf = (row: TData): string => {
    const value = accessorFn(row);
    return typeof value === "string" ? (labels.get(value) ?? "") : "";
  };
  return {
    accessorFn,
    cell: ({ row: { original } }) => (
      <OptionCell options={options} value={accessorFn(original)} />
    ),
    header: TextHeader,
    id,
    meta: {
      className: "w-(--column-size)",
      label,
      options,
      showFrom,
      variant: "select",
    },
    size,
    sortFn: (left, right) =>
      labelOf(left.original).localeCompare(labelOf(right.original)),
    ...column,
  };
};
