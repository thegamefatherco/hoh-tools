import { abilityName } from "@hoh-tools/battle-log/names";
import type { SquadRecap } from "@hoh-tools/battle-log/recap";
import type { Side } from "@hoh-tools/battle-log/replay-stats";
import { TextHeader } from "@hoh-tools/equipment-ui/column-header";
import type { SortPreset } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";

import { DetailTable } from "./detail-table.tsx";
import { formatAmount, formatExact, formatShare } from "./format.ts";
import {
  damageColumn,
  mostDealt,
  numberColumn,
  sideColumn,
} from "./squad-columns.tsx";
import { SquadName } from "./squad-name.tsx";
import { useListTable } from "./use-list-table.ts";

/** How wide the table must be for its less important columns, in pixels. */
const SHOW_FROM = { lg: 768, md: 576, sm: 448 } as const;

interface RecapRow extends SquadRecap {
  /** Its damage next to the most any squad dealt, from 0 to 1. */
  bar: number;
  side: Side;
}

const abilityList = ({ abilities }: SquadRecap): string =>
  abilities.map(({ count, id }) => `${count}× ${abilityName(id)}`).join(", ");

const SquadCell = ({
  hasAbilities,
  row,
}: {
  /** Whether the abilities have a column of their own. */
  hasAbilities: boolean;
  row: RecapRow;
}) => (
  <span className="flex min-w-0 flex-col">
    <SquadName {...row} />
    {row.support !== null && (
      <span className="text-muted-foreground truncate">
        with {row.support.name}
      </span>
    )}
    {!hasAbilities && row.abilities.length > 0 && (
      <span className="text-muted-foreground whitespace-normal">
        {abilityList(row)}
      </span>
    )}
  </span>
);

const COLUMNS: ColumnDef<DataTableFeatures, RecapRow>[] = [
  {
    accessorFn: ({ name }) => name,
    cell: ({ row: { original }, table }) => (
      <SquadCell
        hasAbilities={table.getColumn("abilities")?.getIsVisible() ?? false}
        row={original}
      />
    ),
    enableHiding: false,
    header: TextHeader,
    id: "squad",
    meta: { label: "Squad" },
    // What it keeps in a table too wide for its panel; else it takes the room that is left.
    size: 176,
  },
  damageColumn<RecapRow>({
    barOf: ({ bar }) => bar,
    dealtOf: ({ dealt }) => dealt,
    sideOf: ({ side }) => side,
    titleOf: ({ dealt, support }) =>
      support === null
        ? formatExact(dealt)
        : `${formatExact(dealt)}, of which ${support.name} ${formatExact(support.dealt)}`,
  }),
  numberColumn<RecapRow>({
    id: "share",
    label: "Share",
    showFrom: SHOW_FROM.md,
    text: ({ share }) => formatShare(share),
    title: "Of the whole side's damage",
    value: ({ share }) => share,
  }),
  numberColumn<RecapRow>({
    id: "taken",
    label: "Taken",
    showFrom: SHOW_FROM.sm,
    text: ({ taken }) => formatAmount(taken),
    title: "Damage taken",
    value: ({ taken }) => taken,
  }),
  numberColumn<RecapRow>({
    id: "healed",
    label: "Healed",
    showFrom: SHOW_FROM.md,
    text: ({ healed }) => formatAmount(healed),
    title: "Health given back to anybody",
    value: ({ healed }) => healed,
  }),
  {
    accessorFn: abilityList,
    cell: ({ row: { original } }) => (
      <span className="text-muted-foreground">
        {abilityList(original) || "None"}
      </span>
    ),
    enableSorting: false,
    header: TextHeader,
    id: "abilities",
    meta: {
      className: "w-(--column-size) whitespace-normal",
      label: "Abilities used",
      showFrom: SHOW_FROM.lg,
    },
    size: 224,
  },
  sideColumn<RecapRow>("Side", ({ side }) => side),
];
const PINNED = ["squad"];
const FILTERS = ["side"];
const VALUES = { side: ({ side }: RecapRow): string => side };
const SORTS: readonly SortPreset[] = [
  { label: "Your side first", sorting: [] },
  { label: "Most damage", sorting: [{ desc: true, id: "dealt" }] },
  { label: "Most healed", sorting: [{ desc: true, id: "healed" }] },
  { label: "Most damage taken", sorting: [{ desc: true, id: "taken" }] },
];

const recapKeyOf = ({ key, side }: RecapRow): string => `${side}-${key}`;

/** What each squad of both sides did, the most damage first within a side. */
export const RecapTable = ({
  enemy,
  own,
}: Readonly<Record<Side, readonly SquadRecap[]>>) => {
  const rows = useMemo(() => {
    const most = mostDealt([...own, ...enemy]);
    const rowsOf = (side: Side, squads: readonly SquadRecap[]): RecapRow[] =>
      squads.map((squad) => ({ ...squad, bar: squad.dealt / most, side }));
    return [...rowsOf("own", own), ...rowsOf("enemy", enemy)];
  }, [enemy, own]);
  const list = useListTable({
    columns: COLUMNS,
    getRowId: recapKeyOf,
    name: "battle-recap",
    pinned: PINNED,
    rows,
    values: VALUES,
  });
  return (
    <DetailTable filters={FILTERS} label="Squads" list={list} sorts={SORTS} />
  );
};
