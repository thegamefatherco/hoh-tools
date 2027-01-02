import type { SquadStats } from "@hoh-tools/battle-log/replay-stats";
import { TextHeader } from "@hoh-tools/equipment-ui/column-header";
import type { SortPreset } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";

import { DetailTable } from "./detail-table.tsx";
import {
  formatAmount,
  formatClock,
  formatExact,
  formatSeconds,
  formatShare,
} from "./format.ts";
import {
  damageColumn,
  mostDealt,
  numberColumn,
  sideColumn,
} from "./squad-columns.tsx";
import { SquadName } from "./squad-name.tsx";
import { useListTable } from "./use-list-table.ts";

const MS_PER_SECOND = 1000;
/** How wide the table must be for its less important columns, in pixels. */
const SHOW_FROM = { lg: 896, md: 768, sm: 576, xl: 1024, xs: 448 } as const;

interface SquadRow extends SquadStats {
  /** Its damage next to the most any squad dealt, from 0 to 1. */
  bar: number;
}

const COLUMNS: ColumnDef<DataTableFeatures, SquadRow>[] = [
  {
    accessorFn: ({ name }) => name,
    cell: ({ row: { original } }) => <SquadName {...original} />,
    enableHiding: false,
    header: TextHeader,
    id: "squad",
    meta: { label: "Squad" },
    // What it keeps in a table too wide for its panel; else it takes the room that is left.
    size: 176,
  },
  damageColumn<SquadRow>({
    barOf: ({ bar }) => bar,
    dealtOf: ({ dealt }) => dealt,
    sideOf: ({ side }) => side,
  }),
  numberColumn<SquadRow>({
    id: "healed",
    label: "Healed",
    showFrom: SHOW_FROM.sm,
    text: ({ healed }) => formatAmount(healed),
    title: "Health given back to anybody",
    value: ({ healed }) => healed,
  }),
  numberColumn<SquadRow>({
    id: "taken",
    label: "Taken",
    showFrom: SHOW_FROM.xs,
    text: ({ taken }) => formatAmount(taken),
    title: "Damage taken",
    value: ({ taken }) => taken,
  }),
  numberColumn<SquadRow>({
    id: "crits",
    label: "Crits",
    showFrom: SHOW_FROM.md,
    text: ({ attacks, crits }) =>
      attacks === 0 ? "–" : formatShare(crits / attacks),
    title: "Basic attacks that were critical",
    value: ({ attacks, crits }) =>
      attacks === 0 ? undefined : crits / attacks,
  }),
  numberColumn<SquadRow>({
    id: "dodged",
    label: "Dodged",
    showFrom: SHOW_FROM.xl,
    text: ({ dodged }) => formatExact(dodged),
    title: "Attacks on them that missed",
    value: ({ dodged }) => dodged,
  }),
  numberColumn<SquadRow>({
    id: "casts",
    label: "Casts",
    showFrom: SHOW_FROM.md,
    text: ({ casts }) => formatExact(casts),
    title: "Times an ability was used",
    value: ({ casts }) => casts,
  }),
  numberColumn<SquadRow>({
    id: "firstCast",
    label: "First cast",
    showFrom: SHOW_FROM.xl,
    size: 104,
    text: ({ firstCast }) =>
      firstCast === null ? "–" : formatClock(firstCast),
    title: "When an ability was used for the first time",
    value: ({ firstCast }) => firstCast ?? undefined,
  }),
  numberColumn<SquadRow>({
    id: "disabled",
    label: "Disabled",
    showFrom: SHOW_FROM.lg,
    size: 104,
    text: ({ controlled }) => formatSeconds(controlled / MS_PER_SECOND),
    title: "Time stunned, frozen, charmed or taunted, of all of them together",
    value: ({ controlled }) => controlled,
  }),
  numberColumn<SquadRow>({
    id: "lived",
    label: "Lived",
    showFrom: SHOW_FROM.sm,
    size: 104,
    text: ({ aliveFor, isAlive }) =>
      isAlive ? "To the end" : formatSeconds(aliveFor / MS_PER_SECOND),
    title: "How long the last of them stood",
    // To the end is longer than anybody who fell.
    value: ({ aliveFor, isAlive }) =>
      isAlive ? Number.MAX_SAFE_INTEGER : aliveFor,
  }),
  sideColumn<SquadRow>("Side", ({ side }) => side),
];
const PINNED = ["squad"];
const FILTERS = ["side"];
const VALUES = { side: ({ side }: SquadRow): string => side };
const SORTS: readonly SortPreset[] = [
  { label: "Most damage", sorting: [] },
  { label: "Most healed", sorting: [{ desc: true, id: "healed" }] },
  { label: "Most damage taken", sorting: [{ desc: true, id: "taken" }] },
  { label: "Lived the longest", sorting: [{ desc: true, id: "lived" }] },
];

const squadKeyOf = ({ key }: SquadRow): string => key;

/** What each squad of a recording did. They come with the most damage first. */
export const SquadTable = ({ squads }: { squads: readonly SquadStats[] }) => {
  const rows = useMemo(() => {
    const most = mostDealt(squads);
    return squads.map((squad) => ({ ...squad, bar: squad.dealt / most }));
  }, [squads]);
  const list = useListTable({
    columns: COLUMNS,
    getRowId: squadKeyOf,
    name: "battle-squads",
    pinned: PINNED,
    rows,
    values: VALUES,
  });
  return (
    <DetailTable filters={FILTERS} label="Squads" list={list} sorts={SORTS} />
  );
};
