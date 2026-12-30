import { className, colorName, heroName } from "@hoh-tools/equipment/data";
import { TIER_VALUES } from "@hoh-tools/equipment/strength";
import type { SortPreset } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import type { DataTableRowProps } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { DataTableCells } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { TableRow } from "@hoh-tools/ui/components/table";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import { cn } from "@hoh-tools/ui/lib/utils";
import type { ColumnDef } from "@tanstack/react-table";
import { createContext, useContext } from "react";

import { NumberHeader, TextHeader } from "./column-header.tsx";
import {
  CLASS_OPTIONS,
  COLOR_OPTIONS,
  PLAN_OPTIONS,
  TIER_OPTIONS,
  UNIT_TYPE_OPTIONS,
} from "./filter-options.tsx";
import { heroSearchText } from "./filters.ts";
import { formatFit, formatGain } from "./format.ts";
import { PLAN_LABELS } from "./hero-plans.ts";
import { HERO_VALUES, heroFit, heroGain } from "./hero-rows.ts";
import type { HeroRow } from "./hero-rows.ts";
import { ClassIcon, ElementIcon } from "./icons.tsx";
import { optionColumn } from "./option-column.tsx";
import { matchesSearch } from "./team-model.ts";

const ICON_SIZE = 18;
const PERCENT = 100;
/** How wide the list must be for the class' name, in pixels. */
const SHOW_CLASS_FROM = 672;

/** Left edge of a hero row, in the hero's element colour. */
const COLOR_EDGE: Readonly<Record<string, string>> = {
  blue: "bg-sky-500",
  green: "bg-emerald-500",
  purple: "bg-violet-500",
  red: "bg-red-500",
  yellow: "bg-amber-400",
};

/** Opens a hero's page; in a context, so that the columns stay the same objects. */
export const SelectHeroContext = createContext<(heroId: string) => void>(() => {
  // Replaced by the panel.
});

/** A hero's row. A click anywhere on it, the button with the hero's name included, opens the hero. */
export const HeroTableRow = ({
  className: rowClass,
  row,
  ...props
}: DataTableRowProps<HeroRow>) => {
  const onSelect = useContext(SelectHeroContext);
  return (
    <TableRow
      {...props}
      className={cn("group/row cursor-pointer", rowClass)}
      onClick={() => {
        onSelect(row.original.hero.id);
      }}
    >
      <DataTableCells row={row} />
    </TableRow>
  );
};

const HeroCell = ({
  isPlanShown,
  row,
}: {
  /** Whether the plan has a column of its own. */
  isPlanShown: boolean;
  row: HeroRow;
}) => (
  <span className="flex min-w-0 items-center gap-1.5">
    <ElementIcon
      color={row.color}
      size={ICON_SIZE}
      title={colorName(row.color)}
    />
    {/* For the keyboard and screen readers: its click reaches the row, which opens the hero. */}
    <button
      className="focus-visible:after:ring-ring min-w-0 cursor-pointer truncate text-left font-medium outline-none after:pointer-events-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset"
      type="button"
    >
      {heroName(row.hero.id)}
    </button>
    {!isPlanShown && row.plan !== undefined && row.plan !== "inUse" && (
      <span className="text-muted-foreground hidden shrink-0 @md:inline">
        {PLAN_LABELS[row.plan]}
      </span>
    )}
  </span>
);

const FitCell = ({ row }: { row: HeroRow }) => {
  if (!row.rated) {
    return <span className="text-muted-foreground">No rating</span>;
  }
  if (row.worn === 0) {
    return <span className="text-muted-foreground">Nothing worn</span>;
  }
  return <>{formatFit(row.currentFit)}</>;
};

const GainCell = ({ best }: HeroRow) =>
  best !== undefined && best.gain > 0 ? (
    <span className="text-emerald-700 dark:text-emerald-400">
      {formatGain(best.gain, best.gainRatio)}
    </span>
  ) : (
    <span className="text-muted-foreground">—</span>
  );

export const HERO_COLUMNS: ColumnDef<DataTableFeatures, HeroRow>[] = [
  {
    cell: ({ row: { original } }) => (
      <>
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-0 left-0 w-0.5",
            COLOR_EDGE[original.color]
          )}
        />
        <ClassIcon
          classId={original.classId}
          className="text-muted-foreground"
          size={ICON_SIZE}
          title={className(original.classId)}
        />
      </>
    ),
    enableHiding: false,
    enableSorting: false,
    header: () => <span className="sr-only">Class</span>,
    id: "icon",
    meta: { className: "w-(--column-size) px-1.5" },
    size: 32,
  },
  {
    accessorFn: ({ hero }) => heroName(hero.id),
    cell: ({ row: { original }, table }) => (
      <HeroCell
        isPlanShown={table.getColumn("plan")?.getIsVisible() ?? false}
        row={original}
      />
    ),
    enableColumnFilter: true,
    enableHiding: false,
    filterFn: ({ original }, _columnId, query: string) =>
      matchesSearch(heroSearchText(original.hero.id), query),
    header: TextHeader,
    id: "hero",
    meta: { label: "Hero" },
    // What it keeps in a table too wide for its panel; else it takes the room that is left.
    size: 160,
  },
  {
    accessorFn: HERO_VALUES.class,
    cell: ({ row: { original } }) => className(original.classId),
    header: TextHeader,
    id: "class",
    meta: {
      className: "text-muted-foreground w-(--column-size) truncate",
      label: "Class",
      options: CLASS_OPTIONS,
      showFrom: SHOW_CLASS_FROM,
      variant: "select",
    },
    size: 144,
    sortFn: (left, right) =>
      className(left.original.classId).localeCompare(
        className(right.original.classId)
      ),
  },
  {
    accessorFn: ({ hero }) => hero.level,
    header: ({ column }) => <NumberHeader column={column} label="Lv" />,
    id: "level",
    meta: {
      className: "w-(--column-size) text-right tabular-nums @max-md:w-10",
      label: "Level",
      variant: "number",
    },
    size: 64,
  },
  {
    accessorFn: heroFit,
    cell: ({ row: { original } }) => <FitCell row={original} />,
    header: NumberHeader,
    id: "fit",
    meta: {
      className: "w-(--column-size) text-right tabular-nums @max-md:w-24",
      label: "Fit now",
      max: PERCENT,
      min: 0,
      unit: "%",
      variant: "number",
    },
    size: 112,
  },
  {
    accessorFn: heroGain,
    cell: ({ row: { original } }) => <GainCell {...original} />,
    header: NumberHeader,
    id: "gain",
    meta: {
      className: "w-(--column-size) text-right tabular-nums @max-md:w-16",
      label: "Gain",
    },
    size: 80,
  },
  optionColumn({
    accessorFn: HERO_VALUES.color,
    id: "color",
    label: "Colour",
    options: COLOR_OPTIONS,
    size: 104,
  }),
  optionColumn({
    accessorFn: HERO_VALUES.plan,
    id: "plan",
    label: "Plan",
    options: PLAN_OPTIONS,
    size: 96,
  }),
  optionColumn({
    accessorFn: HERO_VALUES.gear,
    id: "gear",
    label: "Gear",
    options: [
      { label: "Wearing gear", value: "worn" },
      { label: "Nothing worn", value: "none" },
    ],
    size: 120,
  }),
  optionColumn({
    accessorFn: HERO_VALUES.tier,
    id: "tier",
    label: "Campaign tier",
    options: TIER_OPTIONS,
    size: 136,
    sortFn: ({ original: left }, { original: right }) =>
      (TIER_VALUES[left.tier] ?? 0) - (TIER_VALUES[right.tier] ?? 0),
  }),
  optionColumn({
    accessorFn: HERO_VALUES.unitType,
    id: "unitType",
    label: "Unit type",
    options: UNIT_TYPE_OPTIONS,
    size: 144,
  }),
  optionColumn({
    accessorFn: HERO_VALUES.upgrade,
    id: "upgrade",
    label: "Better build",
    options: [
      { label: "Can gain", value: "yes" },
      { label: "Nothing to gain", value: "no" },
    ],
    size: 136,
  }),
];

export const HERO_MAIN_FILTERS = ["class", "color", "plan", "gear"];
export const HERO_MORE_FILTERS = [
  "tier",
  "unitType",
  "level",
  "fit",
  "upgrade",
];

export const HERO_SORTS: readonly SortPreset[] = [
  { label: "Wearing gear first", sorting: [] },
  { label: "Most to gain", sorting: [{ desc: true, id: "gain" }] },
  { label: "Best fit now", sorting: [{ desc: true, id: "fit" }] },
  { label: "Worst fit now", sorting: [{ desc: false, id: "fit" }] },
  { label: "Highest level", sorting: [{ desc: true, id: "level" }] },
  { label: "Name", sorting: [{ desc: false, id: "hero" }] },
];
