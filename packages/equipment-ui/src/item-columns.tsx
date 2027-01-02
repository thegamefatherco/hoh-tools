import {
  attributeName,
  heroName,
  itemName,
  setName,
} from "@hoh-tools/equipment/data";
import type { OwnedItem } from "@hoh-tools/equipment/model";
import type { ItemReview, KeepReason } from "@hoh-tools/equipment/review";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import type { SortPreset } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import { DataTableExpandButton } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { ONLY_WHEN_CHOSEN } from "@hoh-tools/ui/lib/column-choices";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import type { ColumnDef } from "@tanstack/react-table";
import { ThumbsUp } from "lucide-react";
import { createContext, useContext } from "react";

import { hasAll, hasAny, matchesText } from "./column-filters.ts";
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
import { AttributeIcon, Embers, ItemIcon, SetIcon } from "./icons.tsx";
import { ItemName } from "./item-card.tsx";
import {
  fitAtMax,
  gainAtMax,
  ITEM_VALUES,
  itemFit,
  itemSearchText,
  levelsToMax,
} from "./item-rows.ts";
import { levelText, mainText, subText } from "./item-text.ts";
import { LockButton } from "./lock-button.tsx";
import { optionColumn } from "./option-column.tsx";
import type { LockToggles } from "./use-lock-toggles.ts";

const ITEM_ICON_SIZE = 24;
const PERCENT = 100;
const LEVEL_PREFIX = "Lv ";

/** How wide the list must be for its less important columns, in pixels. */
const SHOW_FROM = { lg: 768, md: 672, sm: 448, xl: 896, xxl: 1024 } as const;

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
        <span className="text-muted-foreground truncate" key={note}>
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
  enableHiding: false,
  enableSorting: false,
  header: () => <span className="sr-only">Stats</span>,
  id: "expand",
  meta: { className: "w-(--column-size) px-1" },
  size: 32,
};

/** `notesOf` names the item's heroes, shown while the column for them, `heroColumnId`, is hidden. */
const itemColumn = (
  heroColumnId: string,
  notesOf: (review: ItemReview) => readonly string[]
): ItemColumn => ({
  accessorFn: ({ item }) => itemName(item.set, item.slot),
  cell: ({ row: { original }, table }) => (
    <ItemCell
      item={original.item}
      notes={
        table.getColumn(heroColumnId)?.getIsVisible() ? [] : notesOf(original)
      }
    />
  ),
  enableHiding: false,
  header: TextHeader,
  id: "item",
  meta: { label: "Item" },
  // What it keeps in a table too wide for its panel; else it takes the room that is left.
  size: 176,
});

const bestHeroText = ({ bestHeroId, bestHeroPlan }: ItemReview): string =>
  bestHeroId === null ? "" : plannedHeroName(bestHeroId, bestHeroPlan);

const ITEM = itemColumn("bestHero", (review) =>
  review.bestHeroId === null ? [] : [bestHeroText(review)]
);

const LEVEL: ItemColumn = {
  accessorFn: ({ item }) => item.level,
  cell: ({ row: { original } }) => <LevelCell {...original} />,
  header: ({ column }) => <NumberHeader column={column} label="Lv" />,
  id: "level",
  meta: {
    className: "w-(--column-size) text-right tabular-nums",
    label: "Level",
    variant: "number",
  },
  size: 64,
};

const MAIN: ItemColumn = {
  accessorFn: ITEM_VALUES.main,
  cell: ({ row: { original } }) => <MainCell {...original} />,
  header: TextHeader,
  id: "main",
  meta: {
    className: "w-(--column-size)",
    label: "Main stat",
    options: ATTRIBUTE_OPTIONS,
    showFrom: SHOW_FROM.xl,
    variant: "select",
  },
  size: 208,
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
    className: "w-(--column-size)",
    label: "Sub stats",
    options: ATTRIBUTE_OPTIONS,
    showFrom: SHOW_FROM.xxl,
    variant: "select",
  },
  size: 112,
};

const BEST_HERO: ItemColumn = {
  accessorFn: ITEM_VALUES.bestHero,
  cell: ({ row: { original } }) => bestHeroText(original),
  header: TextHeader,
  id: "bestHero",
  meta: {
    className: "w-(--column-size) truncate",
    label: "Best for",
    options: HERO_OPTIONS,
    showFrom: SHOW_FROM.md,
    variant: "select",
  },
  size: 176,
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
    className: "w-(--column-size) text-right tabular-nums @max-md:w-14",
    label: "Fit at max",
    max: PERCENT,
    min: 0,
    unit: "%",
    variant: "number",
  },
  size: 72,
};

/** Room for the lock. */
const ACTIONS: ItemColumn = {
  cell: ({ row: { original } }) => <ActionsCell {...original} />,
  enableHiding: false,
  enableSorting: false,
  header: () => <span className="sr-only">Actions</span>,
  id: "actions",
  meta: { className: "w-(--column-size)" },
  size: 40,
};
/** Room for the lock and the checkbox. */
const SELL_ACTIONS: ItemColumn = { ...ACTIONS, size: 64 };

/** Only there to filter by. */
const SEARCH: ItemColumn = {
  accessorFn: itemSearchText,
  enableColumnFilter: true,
  enableHiding: false,
  filterFn: matchesText,
  id: "search",
  meta: { showFrom: ONLY_WHEN_CHOSEN },
};

const SLOT = optionColumn<ItemReview>({
  accessorFn: ITEM_VALUES.slot,
  id: "slot",
  label: "Slot",
  options: SLOT_OPTIONS,
  size: 112,
});

const SET: ItemColumn = {
  accessorFn: ({ item }) => item.set,
  cell: ({ row: { original } }) => (
    <span className="flex min-w-0 items-center gap-1.5">
      <SetIcon set={original.item.set} />
      <span className="truncate">{setName(original.item.set)}</span>
    </span>
  ),
  header: TextHeader,
  id: "set",
  meta: {
    className: "w-(--column-size)",
    label: "Set",
    showFrom: ONLY_WHEN_CHOSEN,
    variant: "select",
  },
  size: 144,
  sortFn: (left, right) =>
    setName(left.original.item.set).localeCompare(
      setName(right.original.item.set)
    ),
};

const RARITY = optionColumn<ItemReview>({
  accessorFn: ITEM_VALUES.rarity,
  id: "rarity",
  label: "Rarity",
  options: RARITY_OPTIONS,
  size: 112,
  sortFn: (left, right) =>
    left.original.item.rarity - right.original.item.rarity,
});

const OWNER = optionColumn<ItemReview>({
  accessorFn: ITEM_VALUES.owner,
  id: "owner",
  label: "Worn or free",
  options: [
    { label: "Worn", value: "worn" },
    { label: "Free", value: "free" },
  ],
  size: 128,
});

/** One item list: its columns, filters and orders. */
export interface ItemTableSetup {
  columns: ItemColumn[];
  mainFilters: readonly string[];
  moreFilters: readonly string[];
  /** The player's choice of columns is kept under it. */
  name: string;
  sorts: readonly SortPreset[];
}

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
        className: "w-(--column-size) text-right",
        label: "Keep or sell",
        showFrom: SHOW_FROM.sm,
      },
      size: 128,
    },
    SLOT,
    SET,
    RARITY,
    OWNER,
    optionColumn<ItemReview>({
      accessorFn: ITEM_VALUES.locked,
      id: "locked",
      label: "Locked",
      options: YES_NO,
      size: 96,
    }),
    optionColumn<ItemReview>({
      accessorFn: ITEM_VALUES.goodFit,
      id: "goodFit",
      label: "Good fit",
      options: YES_NO,
      size: 104,
    }),
    optionColumn<ItemReview>({
      accessorFn: ITEM_VALUES.reasons,
      enableSorting: false,
      filterFn: hasAny,
      id: "reasons",
      label: "Why kept",
      options: Object.entries(REASON_LABELS).map(([value, label]) => ({
        label,
        value,
      })),
      size: 192,
    }),
    ACTIONS,
    SEARCH,
    {
      accessorFn: ITEM_VALUES.verdict,
      // The column with the embers says it too.
      enableHiding: false,
      id: "verdict",
      meta: {
        label: "Keep or sell",
        options: [
          { label: "Keepers", value: "keeper" },
          { label: "Sell candidates", value: "sell" },
        ],
        showFrom: ONLY_WHEN_CHOSEN,
        variant: "select",
      },
    },
  ],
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
  name: "inventory",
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
        className: "w-(--column-size) text-right tabular-nums",
        label: "Better owned",
        showFrom: SHOW_FROM.lg,
        variant: "number",
      },
      size: 128,
    },
    {
      accessorFn: ({ sellEmbers }) => sellEmbers,
      cell: ({ row: { original } }) => <Embers embers={original.sellEmbers} />,
      header: NumberHeader,
      id: "embers",
      meta: {
        className: "w-(--column-size) text-right",
        label: "Embers",
        showFrom: SHOW_FROM.sm,
        variant: "number",
      },
      size: 96,
    },
    SLOT,
    SET,
    RARITY,
    SELL_ACTIONS,
    SEARCH,
    {
      accessorFn: ITEM_VALUES.levelRange,
      // There is a column with the level itself.
      enableHiding: false,
      id: "levelRange",
      meta: {
        label: "Level",
        multiple: false,
        options: [
          { label: "Level 1 only", value: "first" },
          { label: "Above level 1", value: "levelled" },
        ],
        showFrom: ONLY_WHEN_CHOSEN,
        variant: "select",
      },
    },
  ],
  mainFilters: ["slot", "rarity", "levelRange"],
  moreFilters: ["main", "subs", "fit", "bestHero", "embers", "betterOwned"],
  name: "sell",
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
    itemColumn("for", ({ worthLevelling }) =>
      worthLevelling.map(({ heroId, plan }) => plannedHeroName(heroId, plan))
    ),
    LEVEL,
    MAIN,
    SUBS,
    {
      accessorFn: ({ worthLevelling }) =>
        worthLevelling.map(({ heroId }) => heroId),
      cell: ({ row: { original } }) =>
        original.worthLevelling.map(({ heroId, plan }) => (
          <span className="block truncate" key={heroId}>
            {plannedHeroName(heroId, plan)}
          </span>
        )),
      enableSorting: false,
      header: "Level for",
      id: "for",
      meta: {
        className: "w-(--column-size)",
        label: "Level for",
        showFrom: SHOW_FROM.md,
      },
      size: 176,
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
        className: "w-(--column-size) text-right tabular-nums @max-md:w-24",
        label: "Fit at max",
        max: PERCENT,
        min: 0,
        unit: "%",
        variant: "number",
      },
      size: 112,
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
        className: "w-(--column-size) text-right tabular-nums",
        label: "Gain",
        max: PERCENT,
        min: 0,
        showFrom: SHOW_FROM.lg,
        unit: "pts",
        variant: "number",
      },
      size: 96,
    },
    {
      accessorFn: levelsToMax,
      header: NumberHeader,
      id: "levelsToMax",
      meta: {
        className: "w-(--column-size) text-right tabular-nums",
        label: "Levels to max",
        showFrom: SHOW_FROM.xxl,
        variant: "number",
      },
      size: 128,
    },
    SLOT,
    SET,
    RARITY,
    OWNER,
    ACTIONS,
    SEARCH,
  ],
  mainFilters: ["slot", "rarity"],
  moreFilters: ["main", "subs", "level", "levelsToMax", "gain", "fit", "owner"],
  name: "levelling",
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
