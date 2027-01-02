import { BATTLE_MODES, modeLabel } from "@hoh-tools/battle-log/modes";
import { unitName } from "@hoh-tools/battle-log/names";
import type { BattleSummary } from "@hoh-tools/battle-log/record";
import {
  hasAll,
  hasAny,
  matchesText,
} from "@hoh-tools/equipment-ui/column-filters";
import {
  NumberHeader,
  TextHeader,
} from "@hoh-tools/equipment-ui/column-header";
import { optionColumn } from "@hoh-tools/equipment-ui/option-column";
import type { SortPreset } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import { DataTableCells } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import type { DataTableRowProps } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import { TableRow } from "@hoh-tools/ui/components/table";
import { ONLY_WHEN_CHOSEN } from "@hoh-tools/ui/lib/column-choices";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import { cn } from "@hoh-tools/ui/lib/utils";
import type { ColumnDef } from "@tanstack/react-table";
import { Pin } from "lucide-react";
import { createContext, useContext } from "react";

import { BATTLE_VALUES, battleSearchText, PERIODS } from "./battle-rows.ts";
import type { BattleRow } from "./battle-rows.ts";
import { battleTitle, DETAIL_LABELS, STYLE_LABELS } from "./battle-title.ts";
import { formatSeconds, formatWhen } from "./format.ts";
import { RESULT_LABELS, ResultLabel } from "./result-label.tsx";

type BattleColumn = ColumnDef<DataTableFeatures, BattleRow>;

/** How wide the list must be for its less important columns, in pixels. */
const SHOW_FROM = { lg: 896, md: 768, sm: 672, xl: 1024, xxl: 1280 } as const;

/** Opens a battle; in a context, so that the columns stay the same objects. */
export const OpenBattleContext = createContext<(id: string) => void>(() => {
  // Replaced by the list.
});

/** A battle's row. A click anywhere on it, the button with its title included, opens the battle. */
export const BattleTableRow = ({
  className,
  row,
  ...props
}: DataTableRowProps<BattleRow>) => {
  const onOpen = useContext(OpenBattleContext);
  return (
    <TableRow
      {...props}
      className={cn("group/row cursor-pointer", className)}
      onClick={() => {
        onOpen(row.original.battle.id);
      }}
    >
      <DataTableCells row={row} />
    </TableRow>
  );
};

const pointsText = (points: number): string =>
  `${points > 0 ? "+" : ""}${points}`;

const heroNames = (heroes: readonly string[]): string =>
  heroes.map(unitName).join(", ");

const isWithoutReplay = ({ detail, mode }: BattleSummary): boolean =>
  mode === "atlantis" && detail !== "replay";

/** What else there is to say about a battle, without what has a column of its own. */
const notesOf = (
  battle: BattleSummary,
  isShown: (columnId: string) => boolean
): string => {
  const { ally, detail, ownHeroes, points, side, style } = battle;
  const notes: string[] = [];
  if (side === "defense" && !isShown("side")) {
    notes.push("Defense");
  }
  if (ally !== undefined) {
    notes.push(`By ${ally.name || "an ally"}`);
  }
  if (style !== undefined && !isShown("style")) {
    notes.push(STYLE_LABELS[style]);
  }
  if (isWithoutReplay(battle)) {
    notes.push("Open its replay in the game to save it");
  } else if (!isShown("detail")) {
    notes.push(DETAIL_LABELS[detail]);
  }
  if (points !== undefined && !isShown("points")) {
    notes.push(`${pointsText(points)} points`);
  }
  if (ownHeroes.length > 0 && !isShown("ownHeroes")) {
    notes.push(heroNames(ownHeroes));
  }
  return notes.join(" · ");
};

const BattleCell = ({
  battle,
  notes,
}: {
  battle: BattleSummary;
  notes: string;
}) => (
  <span className="flex min-w-0 flex-col">
    <span className="flex min-w-0 items-center gap-1.5">
      {/* For the keyboard and screen readers: its click reaches the row, which opens the battle. */}
      <button
        className="focus-visible:after:ring-ring min-w-0 cursor-pointer truncate text-left font-medium outline-none after:pointer-events-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset"
        title={battleTitle(battle)}
        type="button"
      >
        {battleTitle(battle)}
      </button>
      {battle.isPinned === true && (
        <Pin
          aria-label="Pinned"
          className="text-muted-foreground size-3 shrink-0"
        />
      )}
    </span>
    {notes !== "" && (
      <span className="text-muted-foreground truncate" title={notes}>
        {notes}
      </span>
    )}
  </span>
);

const heroesColumn = (
  id: "enemyHeroes" | "ownHeroes",
  label: string,
  showFrom: number
): BattleColumn => ({
  accessorFn: BATTLE_VALUES[id],
  cell: ({ row: { original } }) => {
    const names = heroNames(original.battle[id]);
    return (
      <span className="text-muted-foreground block truncate" title={names}>
        {names}
      </span>
    );
  },
  enableSorting: false,
  filterFn: hasAll,
  header: TextHeader,
  id,
  meta: {
    className: "w-(--column-size)",
    label,
    showFrom,
    variant: "select",
  },
  size: 208,
});

/** The rows come newest first. */
export const BATTLE_COLUMNS: BattleColumn[] = [
  {
    accessorFn: BATTLE_VALUES.result,
    cell: ({ row: { original } }) => (
      <ResultLabel className="w-full" result={original.battle.result} />
    ),
    enableHiding: false,
    header: TextHeader,
    id: "result",
    meta: {
      className: "w-(--column-size)",
      label: "Result",
      options: Object.entries(RESULT_LABELS).map(([value, label]) => ({
        label,
        value,
      })),
      variant: "select",
    },
    size: 88,
  },
  {
    accessorFn: ({ battle }) => battleTitle(battle),
    cell: ({ row: { original }, table }) => (
      <BattleCell
        battle={original.battle}
        notes={notesOf(
          original.battle,
          (columnId) => table.getColumn(columnId)?.getIsVisible() ?? false
        )}
      />
    ),
    enableHiding: false,
    header: TextHeader,
    id: "battle",
    meta: { label: "Battle" },
    // What it keeps in a table too wide for its panel; else it takes the room that is left.
    size: 240,
  },
  heroesColumn("ownHeroes", "Your heroes", SHOW_FROM.md),
  heroesColumn("enemyHeroes", "Enemy heroes", SHOW_FROM.xxl),
  optionColumn<BattleRow>({
    accessorFn: BATTLE_VALUES.detail,
    id: "detail",
    label: "Detail",
    options: Object.entries(DETAIL_LABELS).map(([value, label]) => ({
      label,
      value,
    })),
    showFrom: SHOW_FROM.sm,
    size: 112,
  }),
  {
    accessorFn: ({ battle }) => battle.points,
    cell: ({ row: { original } }) =>
      original.battle.points === undefined
        ? "–"
        : pointsText(original.battle.points),
    header: NumberHeader,
    id: "points",
    meta: {
      className: "w-(--column-size) text-right tabular-nums",
      label: "Points",
      showFrom: SHOW_FROM.lg,
      variant: "number",
    },
    size: 88,
    sortUndefined: "last",
  },
  {
    accessorFn: ({ battle: { duration } }) =>
      duration === undefined ? undefined : Math.round(duration),
    cell: ({ row: { original } }) =>
      original.battle.duration === undefined
        ? "–"
        : formatSeconds(original.battle.duration),
    header: NumberHeader,
    id: "duration",
    meta: {
      className: "w-(--column-size) text-right tabular-nums",
      label: "Fighting time",
      showFrom: SHOW_FROM.xl,
      unit: "s",
      variant: "number",
    },
    size: 128,
    sortUndefined: "last",
  },
  optionColumn<BattleRow>({
    accessorFn: BATTLE_VALUES.mode,
    id: "mode",
    label: "Kind",
    options: BATTLE_MODES.map(({ id, label }) => ({ label, value: id })),
    size: 128,
    sortFn: ({ original: left }, { original: right }) =>
      modeLabel(left.battle.mode).localeCompare(modeLabel(right.battle.mode)),
  }),
  {
    accessorFn: ({ battle }) => battle.opponent?.name ?? "",
    cell: ({
      row: {
        original: {
          battle: { opponent },
        },
      },
    }) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate">{opponent?.name}</span>
        {opponent?.alliance !== undefined && (
          <span className="text-muted-foreground truncate">
            {opponent.alliance}
          </span>
        )}
      </span>
    ),
    header: TextHeader,
    id: "opponent",
    meta: {
      className: "w-(--column-size)",
      label: "Opponent",
      showFrom: ONLY_WHEN_CHOSEN,
    },
    size: 144,
  },
  optionColumn<BattleRow>({
    accessorFn: BATTLE_VALUES.side,
    id: "side",
    label: "Attack or defense",
    options: [
      { label: "Attack", value: "attack" },
      { label: "Defense", value: "defense" },
    ],
    size: 152,
  }),
  optionColumn<BattleRow>({
    accessorFn: BATTLE_VALUES.style,
    id: "style",
    label: "How it was fought",
    options: Object.entries(STYLE_LABELS).map(([value, label]) => ({
      label,
      value,
    })),
    size: 152,
  }),
  optionColumn<BattleRow>({
    accessorFn: BATTLE_VALUES.fighter,
    id: "fighter",
    label: "Fought by",
    options: [
      { label: "You", value: "you" },
      { label: "An ally", value: "ally" },
    ],
    size: 112,
  }),
  optionColumn<BattleRow>({
    accessorFn: BATTLE_VALUES.pinned,
    id: "pinned",
    label: "Pinned",
    options: [
      { label: "Yes", value: "yes" },
      { label: "No", value: "no" },
    ],
    size: 96,
  }),
  {
    accessorFn: BATTLE_VALUES.server,
    header: TextHeader,
    id: "server",
    meta: {
      className: "w-(--column-size) truncate",
      label: "World",
      showFrom: ONLY_WHEN_CHOSEN,
      variant: "select",
    },
    size: 96,
  },
  {
    accessorFn: ({ battle }) => battle.at,
    cell: ({ row: { original } }) => (
      <span
        className="text-muted-foreground"
        title={formatWhen(original.battle.at)}
      >
        {original.ago}
      </span>
    ),
    enableHiding: false,
    header: NumberHeader,
    id: "at",
    meta: {
      className: "w-(--column-size) text-right @max-md:w-26",
      label: "When",
    },
    size: 120,
  },
  /** Only there to filter by. */
  {
    accessorFn: BATTLE_VALUES.period,
    // There is a column with the time itself.
    enableHiding: false,
    filterFn: hasAny,
    id: "period",
    meta: {
      label: "Time",
      multiple: false,
      options: PERIODS.map(({ label, value }) => ({ label, value })),
      showFrom: ONLY_WHEN_CHOSEN,
      variant: "select",
    },
  },
  {
    accessorFn: battleSearchText,
    enableColumnFilter: true,
    enableHiding: false,
    filterFn: matchesText,
    id: "search",
    meta: { showFrom: ONLY_WHEN_CHOSEN },
  },
];

export const BATTLE_PINNED_COLUMNS = ["result", "battle"];
export const BATTLE_MAIN_FILTERS = ["mode", "result", "detail", "period"];
export const BATTLE_MORE_FILTERS = [
  "ownHeroes",
  "enemyHeroes",
  "side",
  "style",
  "fighter",
  "points",
  "duration",
  "pinned",
];
/** With battles of more than one world. */
export const BATTLE_WORLD_FILTERS = [...BATTLE_MORE_FILTERS, "server"];

export const BATTLE_SORTS: readonly SortPreset[] = [
  { label: "Newest first", sorting: [] },
  { label: "Oldest first", sorting: [{ desc: false, id: "at" }] },
  { label: "Longest fight", sorting: [{ desc: true, id: "duration" }] },
  { label: "Most points", sorting: [{ desc: true, id: "points" }] },
];
