import { DataTableColumnHeader } from "@hoh-tools/ui/components/data-table/data-table-column-header";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import type { Column, RowData } from "@tanstack/react-table";

interface HeaderProps<TData extends RowData> {
  column: Column<DataTableFeatures, TData>;
}

/** A column's name, which opens its sort menu. */
export const TextHeader = <TData extends RowData>({
  column,
}: HeaderProps<TData>) => <DataTableColumnHeader column={column} />;

/** The same, for a right-aligned column. Narrow ones have no room for the icon. */
export const NumberHeader = <TData extends RowData>({
  column,
  label,
  title,
}: HeaderProps<TData> & {
  /** Shorter than the column's own label, which its filter shows. */
  label?: string;
  /** What the column says, when its name alone doesn't tell. */
  title?: string;
}) => (
  <DataTableColumnHeader
    className="ms-auto -me-2 px-2 @max-md:[&_svg]:hidden"
    column={column}
    label={label}
    {...(title !== undefined && { title })}
  />
);
