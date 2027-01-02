import { logStats } from "@hoh-tools/battle-log/log-stats";
import type { LogStats, WinRate } from "@hoh-tools/battle-log/log-stats";
import type { BattleSummary } from "@hoh-tools/battle-log/record";
import { Segmented } from "@hoh-tools/equipment-ui/controls";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hoh-tools/ui/components/collapsible";
import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";

import { formatShare, plural } from "./format.ts";

type Grouping = Exclude<keyof LogStats, "total">;

const GROUPINGS: readonly { id: Grouping; label: string }[] = [
  { id: "byMode", label: "By kind" },
  { id: "byOwnHero", label: "With hero" },
  { id: "byEnemyHero", label: "Against hero" },
];
/** The ones met most often: the rest have too few battles to say much. */
const MAX_ROWS = 12;
const PERCENT = 100;

const shareOf = ({ battles, wins }: WinRate): number =>
  battles === 0 ? 0 : wins / battles;

const WinRow = ({ rate }: { rate: WinRate }) => (
  <li className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_7rem] items-center gap-2">
    <span className="truncate" title={rate.label}>
      {rate.label}
    </span>
    <span aria-hidden className="bg-muted h-2">
      <span
        className="bg-battle-own block h-full"
        style={{ width: `${shareOf(rate) * PERCENT}%` }}
      />
    </span>
    <span className="text-right tabular-nums">
      {formatShare(shareOf(rate))}{" "}
      <span className="text-muted-foreground">
        {rate.wins} of {rate.battles}
      </span>
    </span>
  </li>
);

/** How often the player wins, among the battles that are listed. */
export const LogOverview = ({
  battles,
}: {
  battles: readonly BattleSummary[];
}) => {
  const [grouping, setGrouping] = useState<Grouping>("byMode");
  const stats = useMemo(() => logStats(battles), [battles]);
  if (stats.total.battles === 0) {
    return null;
  }
  const rows = stats[grouping].slice(0, MAX_ROWS);
  return (
    <Collapsible className="border-border border" defaultOpen>
      <CollapsibleTrigger className="group hover:bg-muted focus-visible:ring-ring/50 flex w-full items-center gap-2 px-3 py-2 text-left font-medium outline-none focus-visible:ring-2">
        <span>Win rate</span>
        <span className="text-muted-foreground ml-auto font-normal tabular-nums">
          {formatShare(shareOf(stats.total))} of{" "}
          {plural(stats.total.battles, "battle")}
        </span>
        <ChevronDown
          aria-hidden
          className="text-muted-foreground size-4 shrink-0 transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-border grid gap-3 border-t p-3">
        <Segmented
          label="Compare"
          onChange={setGrouping}
          options={GROUPINGS}
          value={grouping}
        />
        <ul className="grid gap-1.5">
          {rows.map((rate) => (
            <WinRow key={rate.key} rate={rate} />
          ))}
        </ul>
        {stats[grouping].length > MAX_ROWS && (
          <p className="text-muted-foreground">
            The {MAX_ROWS} you met most often, of {stats[grouping].length}.
          </p>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
};
