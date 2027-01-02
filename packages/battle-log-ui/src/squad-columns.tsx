/** Columns of the tables in an opened battle. */
import type { Side } from "@hoh-tools/battle-log/replay-stats";
import {
  NumberHeader,
  TextHeader,
} from "@hoh-tools/equipment-ui/column-header";
import { optionColumn } from "@hoh-tools/equipment-ui/option-column";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import type { ColumnDef, RowData } from "@tanstack/react-table";

import { formatAmount, formatExact } from "./format.ts";
import { ShareBar } from "./share-bar.tsx";

export const SIDE_LABELS: Readonly<Record<Side, string>> = {
  enemy: "Enemy",
  own: "Your side",
};

/** The colour next to a squad's name says it too, so it only shows once it is picked. */
export const sideColumn = <TData extends RowData>(
  label: string,
  sideOf: (row: TData) => Side
): ColumnDef<DataTableFeatures, TData> =>
  optionColumn<TData>({
    accessorFn: sideOf,
    id: "side",
    label,
    options: (["own", "enemy"] as const).map((side) => ({
      label: SIDE_LABELS[side],
      value: side,
    })),
    size: 104,
  });

/** A right-aligned number to sort by; rows without one come last. */
export const numberColumn = <TData extends RowData>({
  id,
  label,
  showFrom,
  size = 96,
  text,
  title,
  value,
}: {
  id: string;
  label: string;
  /** How wide the table must be to show it by itself, in pixels. */
  showFrom?: number;
  /** In pixels. */
  size?: number;
  text: (row: TData) => string;
  /** What is counted, when the label alone doesn't tell. */
  title?: string;
  value: (row: TData) => number | undefined;
}): ColumnDef<DataTableFeatures, TData> => ({
  accessorFn: value,
  cell: ({ row: { original } }) => text(original),
  header: ({ column }) => <NumberHeader column={column} title={title} />,
  id,
  meta: {
    className: "w-(--column-size) text-right tabular-nums",
    label,
    showFrom,
  },
  size,
  sortUndefined: "last",
});

/** Damage with a bar, as long as its share of the most any squad dealt. */
export const damageColumn = <TData extends RowData>({
  barOf,
  dealtOf,
  sideOf,
  titleOf = (row) => formatExact(dealtOf(row)),
}: {
  /** From 0 to 1. */
  barOf: (row: TData) => number;
  dealtOf: (row: TData) => number;
  sideOf: (row: TData) => Side;
  titleOf?: (row: TData) => string;
}): ColumnDef<DataTableFeatures, TData> => ({
  accessorFn: dealtOf,
  cell: ({ row: { original } }) => (
    <span
      className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-2"
      title={titleOf(original)}
    >
      <ShareBar share={barOf(original)} side={sideOf(original)} />
      <span className="text-right tabular-nums">
        {formatAmount(dealtOf(original))}
      </span>
    </span>
  ),
  enableHiding: false,
  header: TextHeader,
  id: "dealt",
  meta: { className: "w-(--column-size) @max-md:w-32", label: "Damage" },
  size: 176,
});

/** The most any of them dealt; 1 when nobody did, to divide by. */
export const mostDealt = (squads: readonly { dealt: number }[]): number =>
  Math.max(1, ...squads.map(({ dealt }) => dealt));
