import { className, colorName, heroName } from "@hoh-tools/equipment/data";
import type { SortPreset } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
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
import { matchesSearch } from "./team-model.ts";

const ICON_SIZE = 18;
const PERCENT = 100;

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

const HeroCell = ({ row }: { row: HeroRow }) => {
  const onSelect = useContext(SelectHeroContext);
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <ElementIcon
        color={row.color}
        size={ICON_SIZE}
        title={colorName(row.color)}
      />
      <button
        className="focus-visible:after:ring-ring min-w-0 truncate text-left font-medium outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset"
        onClick={() => {
          onSelect(row.hero.id);
        }}
        type="button"
      >
        {heroName(row.hero.id)}
      </button>
      {row.plan !== undefined && row.plan !== "inUse" && (
        <span className="text-muted-foreground hidden shrink-0 @md:inline">
          {PLAN_LABELS[row.plan]}
        </span>
      )}
    </span>
  );
};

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
    enableSorting: false,
    header: () => <span className="sr-only">Class</span>,
    id: "icon",
    meta: { className: "w-8 px-1.5" },
  },
  {
    accessorFn: ({ hero }) => heroName(hero.id),
    cell: ({ row: { original } }) => <HeroCell row={original} />,
    enableColumnFilter: true,
    filterFn: ({ original }, _columnId, query: string) =>
      matchesSearch(heroSearchText(original.hero.id), query),
    header: TextHeader,
    id: "hero",
    meta: { label: "Hero" },
  },
  {
    accessorFn: HERO_VALUES.class,
    cell: ({ row: { original } }) => className(original.classId),
    header: TextHeader,
    id: "class",
    meta: {
      className: "text-muted-foreground hidden w-36 truncate @2xl:table-cell",
      label: "Class",
      options: CLASS_OPTIONS,
      variant: "select",
    },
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
      className: "w-10 text-right tabular-nums @md:w-16",
      label: "Level",
      variant: "number",
    },
  },
  {
    accessorFn: heroFit,
    cell: ({ row: { original } }) => <FitCell row={original} />,
    header: NumberHeader,
    id: "fit",
    meta: {
      className: "w-24 text-right tabular-nums @md:w-28",
      label: "Fit now",
      max: PERCENT,
      min: 0,
      unit: "%",
      variant: "number",
    },
  },
  {
    accessorFn: heroGain,
    cell: ({ row: { original } }) => <GainCell {...original} />,
    header: NumberHeader,
    id: "gain",
    meta: { className: "w-16 text-right tabular-nums @md:w-20", label: "Gain" },
  },
  {
    accessorFn: HERO_VALUES.color,
    id: "color",
    meta: { label: "Colour", options: COLOR_OPTIONS, variant: "select" },
  },
  {
    accessorFn: HERO_VALUES.plan,
    id: "plan",
    meta: { label: "Plan", options: PLAN_OPTIONS, variant: "select" },
  },
  {
    accessorFn: HERO_VALUES.gear,
    id: "gear",
    meta: {
      label: "Gear",
      options: [
        { label: "Wearing gear", value: "worn" },
        { label: "Nothing worn", value: "none" },
      ],
      variant: "select",
    },
  },
  {
    accessorFn: HERO_VALUES.tier,
    id: "tier",
    meta: { label: "Campaign tier", options: TIER_OPTIONS, variant: "select" },
  },
  {
    accessorFn: HERO_VALUES.unitType,
    id: "unitType",
    meta: {
      label: "Unit type",
      options: UNIT_TYPE_OPTIONS,
      variant: "select",
    },
  },
  {
    accessorFn: HERO_VALUES.upgrade,
    id: "upgrade",
    meta: {
      label: "Better build",
      options: [
        { label: "Can gain", value: "yes" },
        { label: "Nothing to gain", value: "no" },
      ],
      variant: "select",
    },
  },
];

/** Columns there only to filter by. */
export const HERO_HIDDEN_COLUMNS = {
  color: false,
  gear: false,
  plan: false,
  tier: false,
  unitType: false,
  upgrade: false,
};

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
