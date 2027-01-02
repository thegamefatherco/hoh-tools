import type {
  BattleDetails,
  BattleSummary,
} from "@hoh-tools/battle-log/record";
import { Button } from "@hoh-tools/ui/components/button";
import { useEffect, useMemo, useState } from "react";

import { BattleFilterBar, BattleList } from "./battle-list.tsx";
import { BattlePage } from "./battle-page.tsx";
import { filterBattles, NO_FILTERS, toGroups } from "./filters.ts";
import type { BattleFilters } from "./filters.ts";
import { plural } from "./format.ts";
import { LogOverview } from "./log-overview.tsx";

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

/** The battle log: the list with its filters, or the battle that is open. */
export const BattleLog = ({
  battles,
  loadDetails,
  onDelete,
  onPin,
}: BattleLogProps) => {
  const now = useMinute();
  const [filters, setFilters] = useState<BattleFilters>(NO_FILTERS);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = battles.find(({ id }) => id === openId);
  const shown = useMemo(
    () => filterBattles(battles, filters, now),
    [battles, filters, now]
  );
  const groups = useMemo(() => toGroups(shown), [shown]);
  const servers = useMemo(
    () => [...new Set(battles.map(({ server }) => server))].toSorted(),
    [battles]
  );
  const isFiltered = shown.length < battles.length;

  return (
    <div className="@container mx-auto flex w-full max-w-[96rem] flex-col gap-3 p-3 text-xs">
      {open === undefined ? (
        <>
          <BattleFilterBar
            filters={filters}
            onChange={(change) => {
              setFilters((current) => ({ ...current, ...change }));
            }}
            servers={servers}
          />
          {isFiltered && (
            <p className="text-muted-foreground flex items-center gap-2">
              {plural(shown.length, "battle")} of {battles.length}
              <Button
                onClick={() => {
                  setFilters(NO_FILTERS);
                }}
                size="xs"
                variant="ghost"
              >
                Clear the filters
              </Button>
            </p>
          )}
          <LogOverview battles={shown} />
          <BattleList
            groups={groups}
            hasBattles={battles.length > 0}
            onOpen={({ id }) => {
              setOpenId(id);
            }}
          />
        </>
      ) : (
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
    </div>
  );
};
