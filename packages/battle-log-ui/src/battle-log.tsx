import type {
  BattleDetails,
  BattleSummary,
} from "@hoh-tools/battle-log/record";
import { PageHeader } from "@hoh-tools/ui/components/page-header";
import { useEffect, useMemo, useState } from "react";

import { BATTLE_COLUMNS, BATTLE_PINNED_COLUMNS } from "./battle-columns.tsx";
import { BattlePage } from "./battle-page.tsx";
import {
  BATTLE_OPTION_LABELS,
  BATTLE_VALUES,
  battleRows,
} from "./battle-rows.ts";
import type { BattleRow } from "./battle-rows.ts";
import { BattleTable, BattleToolbar, NoBattles } from "./battle-table.tsx";
import { formatExact, plural } from "./format.ts";
import { LogOverview } from "./log-overview.tsx";
import { useListTable } from "./use-list-table.ts";

const MINUTE_MS = 60_000;

export interface BattleLogProps {
  battles: readonly BattleSummary[];
  /** Define it outside the component, or memoize it. */
  loadDetails: (id: string) => Promise<BattleDetails | null>;
  onDelete: (ids: readonly string[]) => void;
  onPin: (id: string, isPinned: boolean) => void;
}

/** The time, as exact as filters and "5 minutes ago" need it. */
const useMinute = (): number => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, MINUTE_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
};

const battleIdOf = ({ battle }: BattleRow): string => battle.id;

/** The battle log: the list with its filters, or the battle that is open. */
export const BattleLog = ({
  battles,
  loadDetails,
  onDelete,
  onPin,
}: BattleLogProps) => {
  const now = useMinute();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = battles.find(({ id }) => id === openId);
  const rows = useMemo(() => battleRows(battles, now), [battles, now]);
  // Here, so that the filters are still set after a look at a battle.
  const { isWidened, ref, table } = useListTable({
    columns: BATTLE_COLUMNS,
    getRowId: battleIdOf,
    name: "battles",
    optionLabels: BATTLE_OPTION_LABELS,
    pinned: BATTLE_PINNED_COLUMNS,
    rows,
    values: BATTLE_VALUES,
  });
  const { rows: filtered } = table.getFilteredRowModel();
  const shown = useMemo(
    () => filtered.map(({ original }) => original.battle),
    [filtered]
  );
  const hasWorlds = useMemo(
    () => new Set(battles.map(({ server }) => server)).size > 1,
    [battles]
  );

  return (
    <div className="@container mx-auto flex w-full max-w-[96rem] flex-col gap-3 p-3 text-xs">
      {open !== undefined && (
        <BattlePage
          key={open.id}
          loadDetails={loadDetails}
          onBack={() => {
            setOpenId(null);
          }}
          onDelete={() => {
            onDelete([open.id]);
            setOpenId(null);
          }}
          onPin={(isPinned) => {
            onPin(open.id, isPinned);
          }}
          summary={open}
        />
      )}
      {open === undefined && (
        <PageHeader title="Battle log">
          {battles.length > 0 && (
            <span className="text-muted-foreground" role="status">
              {formatExact(shown.length)} of {plural(battles.length, "battle")}
            </span>
          )}
        </PageHeader>
      )}
      {open === undefined && battles.length === 0 && <NoBattles />}
      {open === undefined && battles.length > 0 && (
        <div className="flex flex-col gap-2" ref={ref}>
          <BattleToolbar hasWorlds={hasWorlds} table={table} />
          <LogOverview battles={shown} />
          <BattleTable isWidened={isWidened} onOpen={setOpenId} table={table} />
        </div>
      )}
    </div>
  );
};
