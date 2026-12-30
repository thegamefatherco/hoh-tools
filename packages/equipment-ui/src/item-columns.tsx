import { attributeName, heroName, itemName } from "@hoh-tools/equipment/data";
import type { OwnedItem } from "@hoh-tools/equipment/model";
import type { ItemReview, KeepReason } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import type { SortPreset } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import { DataTableExpandButton } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import type { ColumnDef } from "@tanstack/react-table";
import { ThumbsUp } from "lucide-react";
import { createContext, useContext } from "react";

import { NumberHeader, TextHeader } from "./column-header.tsx";
import {
  ATTRIBUTE_OPTIONS,
  HERO_OPTIONS,
  RARITY_OPTIONS,
  SLOT_OPTIONS,
} from "./filter-options.tsx";
import type { FilterOptions } from "./filter-options.tsx";
import { formatFit } from "./format.ts";
import { plannedHeroName } from "./hero-plans.ts";
import { AttributeIcon, Embers, ItemIcon } from "./icons.tsx";
import { ItemName } from "./item-card.tsx";
import {
  fitAtMax,
  gainAtMax,
  hasAll,
  hasAny,
  ITEM_VALUES,
  itemFit,
  itemSearchText,
  levelsToMax,
  matchesText,
} from "./item-rows.ts";
import { levelText, mainText, subText } from "./item-text.ts";
import { LockButton } from "./lock-button.tsx";
import type { LockToggles } from "./use-lock-toggles.ts";

const ITEM_ICON_SIZE = 24;
const PERCENT = 100;
const LEVEL_PREFIX = "Lv ";

/** Picking items to sell. */
export interface ItemSelection {
  chosen: ReadonlySet<string>;
  onChoose: (itemId: string, isChosen: boolean) => void;
}

/** What the cells need besides the item; in a context, so that the columns stay the same objects. */
export interface ItemTableContextValue {
  locks: LockToggles | null;
  mode: StatMode;
  selection: ItemSelection | null;
}

export const ItemTableContext = createContext<ItemTableContextValue>({
  locks: null,
  mode: "current",
  selection: null,
});

type ItemColumn = ColumnDef<DataTableFeatures, ItemReview>;

const ItemCell = ({
  item,
  notes,
}: {
  item: OwnedItem;
  notes: readonly string[];
}) => (
  <span className="flex min-w-0 items-center gap-2">
    <ItemIcon set={item.set} size={ITEM_ICON_SIZE} slot={item.slot} />
    <span className="flex min-w-0 flex-col">
      <ItemName className="truncate" item={item} />
      {notes.map((note) => (
        <span className="text-muted-foreground truncate @2xl:hidden" key={note}>
          {note}
        </span>
      ))}
    </span>
  </span>
);

const LevelCell = ({ item }: ItemReview) => {
  const { mode } = useContext(ItemTableContext);
  return <>{levelText(item, mode).replace(LEVEL_PREFIX, "")}</>;
};

const MainCell = ({ item }: ItemReview) => {
  const { mode } = useContext(ItemTableContext);
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <AttributeIcon attr={item.main} />
      <span className="truncate">{attributeName(item.main)}</span>
      <span className="text-muted-foreground shrink-0 tabular-nums">
        {mainText(item, mode)}
      </span>
    </span>
  );
};

const SubsCell = ({ item }: ItemReview) => {
  const { mode } = useContext(ItemTableContext);
  return (
    <ul className="flex items-center gap-1.5">
      {item.subs.map((sub) => {
        const text = [attributeName(sub.attr), subText(sub, mode) ?? "locked"];
        return (
          <li
            className={sub.unlocked ? undefined : "opacity-50"}
            key={`${sub.attr}-${sub.unlockAt}`}
          >
            <AttributeIcon attr={sub.attr} title={text.join(" ")} />
            <span className="sr-only">{text.join(" ")}</span>
          </li>
        );
      })}
    </ul>
  );
};

const VerdictCell = ({ sellEmbers, thumbsUp, verdict }: ItemReview) => (
  <span className="flex items-center justify-end gap-1.5">
    {thumbsUp && (
      <span
        className="text-emerald-700 dark:text-emerald-400"
        title="Good fit: the game itself gives it a thumbs up"
      >
        <ThumbsUp aria-hidden className="size-3" />
        <span className="sr-only">Good fit</span>
      </span>
    )}
    {verdict === "sell" ? (
      <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
        Sell <Embers embers={sellEmbers} />
      </span>
    ) : (
      "Keep"
    )}
  </span>
);

const ActionsCell = ({ item }: ItemReview) => {
  const { locks, selection } = useContext(ItemTableContext);
  return (
    <span className="flex items-center justify-end gap-1.5">
      {locks !== null && <LockButton item={item} locks={locks} />}
      {selection !== null && (
        <Checkbox
          aria-label={`Select ${itemName(item.set, item.slot)} to sell`}
          checked={selection.chosen.has(item.id)}
          onCheckedChange={(checked) => {
            selection.onChoose(item.id, checked);
          }}
        />
      )}
    </span>
  );
};

const YES_NO: FilterOptions = [
  { label: "Yes", value: "yes" },
  { label: "No", value: "no" },
];

const REASON_LABELS: Readonly<Record<KeepReason, string>> = {
  build: "In a top build",
  equipped: "Worn",
  locked: "Locked",
  topSlot: "Among the best for its slot",
};

const EXPAND: ItemColumn = {
  cell: ({ row: { original } }) => (
    <DataTableExpandButton
      label={`Stats of ${itemName(original.item.set, original.item.slot)}`}
    />
  ),
  enableSorting: false,
  header: () => <span className="sr-only">Stats</span>,
  id: "expand",
  meta: { className: "w-8 px-1" },
};

/** `notesOf` names the item's heroes, shown while the column for them is hidden. */
const itemColumn = (
  notesOf: (review: ItemReview) => readonly string[]
): ItemColumn => ({
  accessorFn: ({ item }) => itemName(item.set, item.slot),
  cell: ({ row: { original } }) => (
    <ItemCell item={original.item} notes={notesOf(original)} />
  ),
  header: TextHeader,
  id: "item",
  meta: { label: "Item" },
});

const bestHeroText = ({ bestHeroId, bestHeroPlan }: ItemReview): string =>
  bestHeroId === null ? "" : plannedHeroName(bestHeroId, bestHeroPlan);

const ITEM = itemColumn((review) =>
  review.bestHeroId === null ? [] : [bestHeroText(review)]
);

const LEVEL: ItemColumn = {
  accessorFn: ({ item }) => item.level,
  cell: ({ row: { original } }) => <LevelCell {...original} />,
  header: ({ column }) => <NumberHeader column={column} label="Lv" />,
  id: "level",
  meta: {
    className: "w-16 text-right tabular-nums",
    label: "Level",
    variant: "number",
  },
};

const MAIN: ItemColumn = {
  accessorFn: ITEM_VALUES.main,
  cell: ({ row: { original } }) => <MainCell {...original} />,
  header: TextHeader,
  id: "main",
  meta: {
    className: "hidden w-52 @4xl:table-cell",
    label: "Main stat",
    options: ATTRIBUTE_OPTIONS,
    variant: "select",
  },
  sortFn: (left, right) =>
    attributeName(left.original.item.main).localeCompare(
      attributeName(right.original.item.main)
    ),
};

const SUBS: ItemColumn = {
  accessorFn: ITEM_VALUES.subs,
  cell: ({ row: { original } }) => <SubsCell {...original} />,
  enableSorting: false,
  filterFn: hasAll,
  header: "Sub stats",
  id: "subs",
  meta: {
    className: "hidden w-28 @5xl:table-cell",
    label: "Sub stats",
    options: ATTRIBUTE_OPTIONS,
    variant: "select",
  },
};

const BEST_HERO: ItemColumn = {
  accessorFn: ITEM_VALUES.bestHero,
  cell: ({ row: { original } }) => bestHeroText(original),
  header: TextHeader,
  id: "bestHero",
  meta: {
    className: "hidden w-44 truncate @2xl:table-cell",
    label: "Best for",
    options: HERO_OPTIONS,
    variant: "select",
  },
  sortFn: (left, right) =>
    heroName(left.original.bestHeroId ?? "").localeCompare(
      heroName(right.original.bestHeroId ?? "")
    ),
};

const FIT: ItemColumn = {
  accessorFn: itemFit,
  cell: ({ row: { original } }) => formatFit(original.fit),
  header: ({ column }) => <NumberHeader column={column} label="Fit" />,
  id: "fit",
  meta: {
    className: "w-14 text-right tabular-nums @md:w-18",
    label: "Fit at max",
    max: PERCENT,
    min: 0,
    unit: "%",
    variant: "number",
  },
};

/** Room for the lock. */
const ACTIONS: ItemColumn = {
  cell: ({ row: { original } }) => <ActionsCell {...original} />,
  enableSorting: false,
  header: () => <span className="sr-only">Actions</span>,
  id: "actions",
  meta: { className: "w-10" },
};
/** Room for the lock and the checkbox. */
const SELL_ACTIONS: ItemColumn = { ...ACTIONS, meta: { className: "w-16" } };

/** Only filtered by: every column here is hidden. */
const FILTER_ONLY: ItemColumn[] = [
  {
    accessorFn: itemSearchText,
    enableColumnFilter: true,
    filterFn: matchesText,
    id: "search",
  },
  {
    accessorFn: ITEM_VALUES.slot,
    id: "slot",
    meta: { label: "Slot", options: SLOT_OPTIONS, variant: "select" },
  },
  {
    accessorFn: ({ item }) => item.set,
    id: "set",
    meta: { label: "Set", variant: "select" },
  },
  {
    accessorFn: ({ item }) => item.rarity,
    id: "rarity",
    meta: { label: "Rarity", options: RARITY_OPTIONS, variant: "select" },
  },
  {
    accessorFn: ITEM_VALUES.owner,
    id: "owner",
    meta: {
      label: "Worn or free",
      options: [
        { label: "Worn", value: "worn" },
        { label: "Free", value: "free" },
      ],
      variant: "select",
    },
  },
];

const hide = (columns: readonly ItemColumn[]): Record<string, boolean> =>
  Object.fromEntries(columns.map(({ id }) => [id ?? "", false]));

/** One item list: its columns, filters and orders. */
export interface ItemTableSetup {
  columns: ItemColumn[];
  hiddenColumns: Record<string, boolean>;
  mainFilters: readonly string[];
  moreFilters: readonly string[];
  sorts: readonly SortPreset[];
}

const INVENTORY_FILTER_ONLY: ItemColumn[] = [
  ...FILTER_ONLY,
  {
    accessorFn: ITEM_VALUES.locked,
    id: "locked",
    meta: { label: "Locked", options: YES_NO, variant: "select" },
  },
  {
    accessorFn: ITEM_VALUES.goodFit,
    id: "goodFit",
    meta: { label: "Good fit", options: YES_NO, variant: "select" },
  },
  {
    accessorFn: ITEM_VALUES.reasons,
    filterFn: hasAny,
    id: "reasons",
    meta: {
      label: "Why kept",
      options: Object.entries(REASON_LABELS).map(([value, label]) => ({
        label,
        value,
      })),
      variant: "select",
    },
  },
];

/** The rows come best fit first. */
export const INVENTORY_TABLE: ItemTableSetup = {
  columns: [
    EXPAND,
    ITEM,
    LEVEL,
    MAIN,
    SUBS,
    BEST_HERO,
    FIT,
    {
      accessorFn: ({ sellEmbers }) => sellEmbers,
      cell: ({ row: { original } }) => <VerdictCell {...original} />,
      header: NumberHeader,
      id: "embers",
      meta: {
        className: "hidden w-32 text-right @md:table-cell",
        label: "Keep or sell",
      },
    },
    ACTIONS,
    ...INVENTORY_FILTER_ONLY,
    {
      accessorFn: ITEM_VALUES.verdict,
      id: "verdict",
      meta: {
        label: "Keep or sell",
        options: [
          { label: "Keepers", value: "keeper" },
          { label: "Sell candidates", value: "sell" },
        ],
        variant: "select",
      },
    },
  ],
  hiddenColumns: { ...hide(INVENTORY_FILTER_ONLY), verdict: false },
  mainFilters: ["slot", "rarity", "verdict"],
  moreFilters: [
    "main",
    "subs",
    "level",
    "fit",
    "bestHero",
    "owner",
    "locked",
    "goodFit",
    "reasons",
  ],
  sorts: [
    { label: "Best fit first", sorting: [] },
    {
      label: "Highest rarity",
      sorting: [
        { desc: true, id: "rarity" },
        { desc: true, id: "level" },
      ],
    },
    { label: "Highest level", sorting: [{ desc: true, id: "level" }] },
    { label: "Most embers", sorting: [{ desc: true, id: "embers" }] },
  ],
};

const SELL_FILTER_ONLY: ItemColumn[] = [
  ...FILTER_ONLY,
  {
    accessorFn: ITEM_VALUES.levelRange,
    id: "levelRange",
    meta: {
      label: "Level",
      multiple: false,
      options: [
        { label: "Level 1 only", value: "first" },
        { label: "Above level 1", value: "levelled" },
      ],
      variant: "select",
    },
  },
];

/** The rows come least useful first. */
export const SELL_TABLE: ItemTableSetup = {
  columns: [
    EXPAND,
    ITEM,
    LEVEL,
    MAIN,
    SUBS,
    BEST_HERO,
    FIT,
    {
      accessorFn: ({ betterOwned }) => betterOwned,
      header: NumberHeader,
      id: "betterOwned",
      meta: {
        className: "hidden w-32 text-right tabular-nums @3xl:table-cell",
        label: "Better owned",
        variant: "number",
      },
    },
    {
      accessorFn: ({ sellEmbers }) => sellEmbers,
      cell: ({ row: { original } }) => <Embers embers={original.sellEmbers} />,
      header: NumberHeader,
      id: "embers",
      meta: {
        className: "hidden w-24 text-right @md:table-cell",
        label: "Embers",
        variant: "number",
      },
    },
    SELL_ACTIONS,
    ...SELL_FILTER_ONLY,
  ],
  hiddenColumns: hide(SELL_FILTER_ONLY),
  mainFilters: ["slot", "rarity", "levelRange"],
  moreFilters: ["main", "subs", "fit", "bestHero", "embers", "betterOwned"],
  sorts: [
    { label: "Least useful first", sorting: [] },
    { label: "Worst fit first", sorting: [{ desc: false, id: "fit" }] },
    { label: "Most embers", sorting: [{ desc: true, id: "embers" }] },
    { label: "Lowest rarity", sorting: [{ desc: false, id: "rarity" }] },
    { label: "Lowest level", sorting: [{ desc: false, id: "level" }] },
  ],
};

/** The rows come with items for heroes in use first, then the most to gain. */
export const LEVELLING_TABLE: ItemTableSetup = {
  columns: [
    EXPAND,
    itemColumn(({ worthLevelling }) =>
      worthLevelling.map(({ heroId, plan }) => plannedHeroName(heroId, plan))
    ),
    LEVEL,
    MAIN,
    SUBS,
    {
      cell: ({ row: { original } }) =>
        original.worthLevelling.map(({ heroId, plan }) => (
          <span className="block truncate" key={heroId}>
            {plannedHeroName(heroId, plan)}
          </span>
        )),
      enableSorting: false,
      header: "Level for",
      id: "for",
      meta: { className: "hidden w-44 @2xl:table-cell", label: "Level for" },
    },
    {
      accessorFn: fitAtMax,
      cell: ({ row: { original } }) =>
        original.worthLevelling.map(({ currentFit, heroId, potentialFit }) => (
          <span className="block" key={heroId}>
            {formatFit(currentFit)} → {formatFit(potentialFit)}
          </span>
        )),
      header: NumberHeader,
      id: "fit",
      meta: {
        className: "w-24 text-right tabular-nums @md:w-28",
        label: "Fit at max",
        max: PERCENT,
        min: 0,
        unit: "%",
        variant: "number",
      },
    },
    {
      accessorFn: gainAtMax,
      cell: ({ row: { original } }) => (
        <span className="text-emerald-700 dark:text-emerald-400">
          +{Math.round(gainAtMax(original))} pts
        </span>
      ),
      header: NumberHeader,
      id: "gain",
      meta: {
        className: "hidden w-24 text-right tabular-nums @3xl:table-cell",
        label: "Gain",
        max: PERCENT,
        min: 0,
        unit: "pts",
        variant: "number",
      },
    },
    {
      accessorFn: levelsToMax,
      header: NumberHeader,
      id: "levelsToMax",
      meta: {
        className: "hidden w-32 text-right tabular-nums @5xl:table-cell",
        label: "Levels to max",
        variant: "number",
      },
    },
    ACTIONS,
    ...FILTER_ONLY,
  ],
  hiddenColumns: hide(FILTER_ONLY),
  mainFilters: ["slot", "rarity"],
  moreFilters: ["main", "subs", "level", "levelsToMax", "gain", "fit", "owner"],
  sorts: [
    { label: "Biggest gain first", sorting: [] },
    {
      label: "Fewest levels to max",
      sorting: [{ desc: false, id: "levelsToMax" }],
    },
    { label: "Best fit at max", sorting: [{ desc: true, id: "fit" }] },
    { label: "Highest rarity", sorting: [{ desc: true, id: "rarity" }] },
  ],
};
