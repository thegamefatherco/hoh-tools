import { logStats } from "@hoh-tools/battle-log/log-stats";
import type { LogStats, WinRate } from "@hoh-tools/battle-log/log-stats";
import type { BattleSummary } from "@hoh-tools/battle-log/record";
import { Segmented } from "@hoh-tools/equipment-ui/controls";
import { CollapsibleSection } from "@hoh-tools/ui/components/collapsible-section";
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
    <CollapsibleSection
      meta={`${formatShare(shareOf(stats.total))} of ${plural(stats.total.battles, "battle")}`}
      title="Win rate"
    >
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
    </CollapsibleSection>
  );
};
