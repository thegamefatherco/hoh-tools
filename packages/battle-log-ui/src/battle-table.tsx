import {
  DataTableListToolbar,
  DataTableSearch,
} from "@hoh-tools/ui/components/data-table/data-table-list-toolbar";
import { DataTableVirtual } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import type { DataTableInstance } from "@hoh-tools/ui/components/data-table/data-table-virtual";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@hoh-tools/ui/components/empty";
import { NoMatches } from "@hoh-tools/ui/components/no-matches";
import { useCallback, useMemo } from "react";

import {
  BATTLE_MAIN_FILTERS,
  BATTLE_MORE_FILTERS,
  BATTLE_SORTS,
  BATTLE_WORLD_FILTERS,
  BattleTableRow,
  OpenBattleContext,
} from "./battle-columns.tsx";
import { joinedBattles } from "./battle-rows.ts";
import type { BattleRow } from "./battle-rows.ts";

/** About the height of a row, before it is measured. */
const ROW_HEIGHT = 49;

export const BattleToolbar = ({
  hasWorlds,
  table,
}: {
  /** Whether there are battles of more than one world. */
  hasWorlds: boolean;
  table: DataTableInstance<BattleRow>;
}) => (
  <DataTableListToolbar
    mainFilters={BATTLE_MAIN_FILTERS}
    moreFilters={hasWorlds ? BATTLE_WORLD_FILTERS : BATTLE_MORE_FILTERS}
    search={
      <DataTableSearch
        columnId="search"
        label="Search battles"
        placeholder="Search: player, hero or place"
        table={table}
      />
    }
    sorts={BATTLE_SORTS}
    table={table}
  />
);

export const NoBattles = () => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>No battles yet</EmptyTitle>
      <EmptyDescription>
        Battles you fight in this browser show up here. Open the battle history
        of an arena or the battle log of Atlantis in the game to add those.
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);

/** The battles the filters let through. The stages of an Elite Arena match stand together. */
export const BattleTable = ({
  isWidened,
  onOpen,
  table,
}: {
  isWidened: boolean;
  onOpen: (id: string) => void;
  table: DataTableInstance<BattleRow>;
}) => {
  const { rows } = table.getSortedRowModel();
  const joined = useMemo(
    () => joinedBattles(rows.map(({ original }) => original)),
    [rows]
  );
  const rowClassName = useCallback(
    ({ battle }: BattleRow) =>
      joined.has(battle.id) ? "[&>td]:border-b-0!" : undefined,
    [joined]
  );
  return rows.length === 0 ? (
    <NoMatches
      onReset={() => {
        table.resetColumnFilters(true);
      }}
    >
      No battle matches these filters.
    </NoMatches>
  ) : (
    <OpenBattleContext.Provider value={onOpen}>
      <DataTableVirtual
        aria-label="Battles"
        estimateRowHeight={ROW_HEIGHT}
        isWidened={isWidened}
        rowClassName={rowClassName}
        rowComponent={BattleTableRow}
        table={table}
      />
    </OpenBattleContext.Provider>
  );
};
