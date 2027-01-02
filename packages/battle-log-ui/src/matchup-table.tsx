import type { ReplayStats } from "@hoh-tools/battle-log/replay-stats";
import { TextHeader } from "@hoh-tools/equipment-ui/column-header";
import type { SortPreset } from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import type { DataTableFeatures } from "@hoh-tools/ui/lib/data-table-features";
import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";

import { DetailTable } from "./detail-table.tsx";
import { formatAmount, formatExact } from "./format.ts";
import { matchupRows } from "./matchup-rows.ts";
import type { MatchupRow } from "./matchup-rows.ts";
import { numberColumn, sideColumn } from "./squad-columns.tsx";
import { SquadName } from "./squad-name.tsx";
import { useListTable } from "./use-list-table.ts";

const VALUES = {
  from: ({ attacker }: MatchupRow): string => attacker.key,
  side: ({ attacker }: MatchupRow): string => attacker.side,
  to: ({ target }: MatchupRow): string => target.key,
};

const COLUMNS: ColumnDef<DataTableFeatures, MatchupRow>[] = [
  {
    accessorFn: VALUES.from,
    cell: ({ row: { original } }) => <SquadName {...original.attacker} />,
    enableHiding: false,
    header: TextHeader,
    id: "from",
    meta: { label: "From", variant: "select" },
    size: 144,
    sortFn: ({ original: left }, { original: right }) =>
      left.attacker.name.localeCompare(right.attacker.name),
  },
  {
    accessorFn: VALUES.to,
    cell: ({ row: { original } }) => <SquadName {...original.target} />,
    enableHiding: false,
    header: TextHeader,
    id: "to",
    meta: { label: "To", variant: "select" },
    size: 144,
    sortFn: ({ original: left }, { original: right }) =>
      left.target.name.localeCompare(right.target.name),
  },
  numberColumn<MatchupRow>({
    id: "total",
    label: "Damage",
    text: ({ total }) => formatAmount(total),
    value: ({ total }) => total,
  }),
  numberColumn<MatchupRow>({
    id: "hits",
    label: "Hits",
    size: 88,
    text: ({ hits }) => formatExact(hits),
    value: ({ hits }) => hits,
  }),
  sideColumn<MatchupRow>("Attacker", ({ attacker }) => attacker.side),
];
const PINNED = ["from"];
const FILTERS = ["side", "from", "to"];
const SORTS: readonly SortPreset[] = [
  { label: "Most damage", sorting: [] },
  { label: "Most hits", sorting: [{ desc: true, id: "hits" }] },
];

const matchupKeyOf = ({ key }: MatchupRow): string => key;

/** Who hit whom. They come with the most damage first. */
export const MatchupTable = ({
  matchups,
  squads,
}: Pick<ReplayStats, "matchups" | "squads">) => {
  const rows = useMemo(() => matchupRows(matchups, squads), [matchups, squads]);
  const optionLabels = useMemo(() => {
    // The same hero can fight on both sides.
    const names = new Map(
      squads.map(({ key, name, side }) => [
        key,
        side === "own" ? name : `${name} (enemy)`,
      ])
    );
    const nameOf = (key: string): string => names.get(key) ?? key;
    return { from: nameOf, to: nameOf };
  }, [squads]);
  const list = useListTable({
    columns: COLUMNS,
    getRowId: matchupKeyOf,
    name: "battle-matchups",
    optionLabels,
    pinned: PINNED,
    rows,
    values: VALUES,
  });
  return (
    <DetailTable
      filters={FILTERS}
      label="Who hit whom the most"
      list={list}
      sorts={SORTS}
    />
  );
};
