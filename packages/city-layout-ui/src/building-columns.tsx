import {
  AGE_IDS,
  ageLabel,
  ageOrder,
  baseName,
  BUILDINGS,
  typeLabel,
} from "@hoh-tools/city-layout/data";
import { DataTableColumnHeader } from "@hoh-tools/ui/components/data-table/data-table-column-header";
import type { SortPreset } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import type { ColumnSelectOption } from "@hoh-tools/ui/lib/data-table-types";
import type { ColumnDef } from "@tanstack/react-table";

import {
  BuildingCell,
  HandleCell,
  QuantityCell,
  RemoveCell,
} from "./building-row";
import { BUILDING_VALUES, NO_AGE } from "./building-rows";
import type { BuildingRow } from "./building-rows";

type BuildingColumn = ColumnDef<DataTableFeatures, BuildingRow>;

const NO_LEVEL = -1;

const byLabel = (left: ColumnSelectOption, right: ColumnSelectOption): number =>
  left.label.localeCompare(right.label);

const TYPE_OPTIONS: ColumnSelectOption[] = [
  ...new Set(BUILDINGS.map(({ t: type }) => type)),
]
  .map((type) => ({ label: typeLabel(type), value: type }))
  .toSorted(byLabel);

/** In game order, with the cities' own buildings and the ageless ones first. */
const AGE_OPTIONS: ColumnSelectOption[] = [
  { label: "No age", value: NO_AGE },
  ...[...new Set([...BUILDINGS.map(({ a: age }) => age), ...AGE_IDS])]
    .filter((age) => age !== "")
    .toSorted((left, right) => ageOrder(left) - ageOrder(right))
    .map((age) => ({ label: ageLabel(age), value: age })),
];

const SIZE_OPTIONS: ColumnSelectOption[] = [
  ...new Set(
    BUILDINGS.map((building) =>
      BUILDING_VALUES.size({
        building,
        index: 0,
        pinned: 0,
        row: { id: building.id, qty: 0 },
      })
    )
  ),
]
  .toSorted((left, right) =>
    left.localeCompare(right, undefined, { numeric: true })
  )
  .map((size) => ({ label: size, value: size }));

const YES_NO: ColumnSelectOption[] = [
  { label: "Yes", value: "yes" },
  { label: "No", value: "no" },
];

const TOP = "align-top whitespace-normal";

const FILTER_ONLY: BuildingColumn[] = [
  {
    accessorFn: BUILDING_VALUES.type,
    id: "type",
    meta: { label: "Type", options: TYPE_OPTIONS, variant: "select" },
  },
  {
    accessorFn: BUILDING_VALUES.age,
    id: "age",
    meta: { label: "Age", options: AGE_OPTIONS, variant: "select" },
    sortFn: ({ original: left }, { original: right }) =>
      ageOrder(left.building.a) - ageOrder(right.building.a),
  },
  {
    accessorFn: ({ building }) => building.lv,
    id: "level",
    meta: { label: "Level", variant: "number" },
    sortFn: ({ original: left }, { original: right }) =>
      (left.building.lv ?? NO_LEVEL) - (right.building.lv ?? NO_LEVEL),
  },
  {
    accessorFn: BUILDING_VALUES.size,
    id: "size",
    meta: { label: "Size", options: SIZE_OPTIONS, variant: "select" },
  },
  {
    accessorFn: BUILDING_VALUES.pinned,
    id: "pinned",
    meta: { label: "Pinned", options: YES_NO, variant: "select" },
  },
  {
    accessorFn: BUILDING_VALUES.culture,
    id: "culture",
    meta: { label: "Culture", options: YES_NO, variant: "select" },
  },
  {
    accessorFn: BUILDING_VALUES.water,
    id: "water",
    meta: { label: "On water", options: YES_NO, variant: "select" },
  },
];

export const BUILDING_COLUMNS: BuildingColumn[] = [
  {
    cell: ({ row: { original } }) => <HandleCell {...original} />,
    enableSorting: false,
    header: () => <span className="sr-only">Reorder</span>,
    id: "handle",
    meta: { className: `w-6 px-0 ${TOP}` },
  },
  {
    accessorFn: ({ building }) => baseName(building),
    cell: ({ row: { original } }) => <BuildingCell {...original} />,
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    id: "building",
    meta: { className: `px-1 ${TOP}`, label: "Building" },
  },
  {
    accessorFn: ({ row }) => row.qty,
    cell: ({ row: { original } }) => <QuantityCell {...original} />,
    header: ({ column }) => <DataTableColumnHeader column={column} />,
    id: "quantity",
    meta: { className: `w-18 px-1 ${TOP}`, label: "Qty" },
  },
  {
    cell: ({ row: { original } }) => <RemoveCell {...original} />,
    enableSorting: false,
    header: () => <span className="sr-only">Remove</span>,
    id: "remove",
    meta: { className: `w-7 px-0 ${TOP}` },
  },
  ...FILTER_ONLY,
];

/** Columns there only to filter and sort by. */
export const BUILDING_HIDDEN_COLUMNS: Record<string, boolean> =
  Object.fromEntries(FILTER_ONLY.map(({ id }) => [id ?? "", false]));

export const BUILDING_MAIN_FILTERS = ["type", "age", "level"];
export const BUILDING_MORE_FILTERS = ["size", "pinned", "culture", "water"];

export const BUILDING_SORTS: readonly SortPreset[] = [
  { label: "Your order", sorting: [] },
  { label: "Name", sorting: [{ desc: false, id: "building" }] },
  { label: "Highest level", sorting: [{ desc: true, id: "level" }] },
  { label: "Newest age", sorting: [{ desc: true, id: "age" }] },
  { label: "Most of them", sorting: [{ desc: true, id: "quantity" }] },
];
