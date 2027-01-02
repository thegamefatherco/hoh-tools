import { abilityName } from "@hoh-tools/battle-log/names";
import { replayStats } from "@hoh-tools/battle-log/replay-stats";
import type {
  ReplayStats,
  Side,
  SquadStats,
} from "@hoh-tools/battle-log/replay-stats";
import type { Timeline } from "@hoh-tools/battle-log/timeline";
import { useId, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { formatAmount, formatClock, formatShare } from "./format.ts";
import { LineChart } from "./line-chart.tsx";
import { MatchupTable } from "./matchup-table.tsx";
import { ShareBar } from "./share-bar.tsx";
import { SideDot } from "./side-dot.tsx";
import { mostDealt } from "./squad-columns.tsx";
import { SquadCombobox } from "./squad-combobox.tsx";
import { SquadTable } from "./squad-table.tsx";

/** Counted damage this far from the game's own count is worth a warning. */
const MAX_MISMATCH = 0.02;

export const Section = ({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) => {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid min-w-0 content-start gap-2">
      <h3 className="text-sm font-medium" id={id}>
        {title}
      </h3>
      {children}
    </section>
  );
};

const sourceName = (ability: string | null): string => {
  if (ability === null) {
    return "Basic attacks";
  }
  return ability === "?" ? "Other effects" : abilityName(ability);
};

/** What one squad's damage and healing came from. */
const AbilityBreakdown = ({ squads }: { squads: readonly SquadStats[] }) => {
  const [key, setKey] = useState<string | null>(null);
  const squad = squads.find((entry) => entry.key === key) ?? squads[0];
  if (squad === undefined) {
    return null;
  }
  const most = mostDealt(squad.sources);
  return (
    <Section title="Damage and healing by ability">
      <SquadCombobox
        onChange={(next) => {
          setKey(next.key);
        }}
        squads={squads}
        value={squad}
      />
      {squad.sources.length === 0 ? (
        <p className="text-muted-foreground">Neither damage nor healing.</p>
      ) : (
        <ul className="grid gap-1.5">
          {squad.sources.map(({ ability, dealt, healed }) => (
            <li
              className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-2"
              key={ability ?? "basic"}
            >
              <span className="truncate" title={sourceName(ability)}>
                {sourceName(ability)}
              </span>
              <ShareBar share={dealt / most} side={squad.side} />
              <span className="text-right tabular-nums">
                {formatAmount(dealt)}
                {healed > 0 && (
                  <span className="text-muted-foreground">
                    {" "}
                    + {formatAmount(healed)} healed
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
};

const soldiersLost = (kills: ReplayStats["kills"], side: Side): number =>
  kills.filter((kill) => !kill.isHero && kill.side === side).length;

/** Heroes one by one; soldiers fall too often to list. */
const Kills = ({ kills }: Pick<ReplayStats, "kills">) => {
  const heroes = kills.filter(({ isHero }) => isHero);
  return (
    <Section title="Heroes who fell">
      {heroes.length === 0 ? (
        <p className="text-muted-foreground">None.</p>
      ) : (
        <ol className="grid gap-1">
          {heroes.map(({ ability, at, by, name, side }) => (
            <li className="flex gap-2" key={`${side}-${name}-${at}`}>
              <span className="text-muted-foreground shrink-0 tabular-nums">
                {formatClock(at)}
              </span>
              <SideDot className="mt-1 size-2" side={side} />
              <span>
                <span className="font-medium">{name}</span>
                {by !== null && (
                  <span className="text-muted-foreground">
                    {" "}
                    by {by}
                    {ability !== null && ` (${abilityName(ability)})`}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className="text-muted-foreground">
        Soldiers lost: {soldiersLost(kills, "own")} of yours,{" "}
        {soldiersLost(kills, "enemy")} of the enemy&apos;s.
      </p>
    </Section>
  );
};

/** Everything that can be counted in a recording. */
export const ReplayStatistics = ({ timeline }: { timeline: Timeline }) => {
  const { kills, matchups, series, squads } = useMemo(
    () => replayStats(timeline),
    [timeline]
  );
  const { mismatch } = timeline;
  return (
    <div className="grid gap-5">
      {mismatch !== null && mismatch > MAX_MISMATCH && (
        <p className="text-fb-orange" role="note">
          The damage counted here is {formatShare(mismatch)} off what the game
          counted, so take these numbers as a rough guide.
        </p>
      )}
      <div className="grid gap-5 @3xl:grid-cols-2">
        <LineChart
          format={formatShare}
          max={1}
          points={series.map(({ at, enemyHealth, ownHealth }) => ({
            at,
            enemy: enemyHealth,
            own: ownHealth,
          }))}
          title="Health left"
        />
        <LineChart
          format={formatAmount}
          points={series.map(({ at, enemyDamage, ownDamage }) => ({
            at,
            enemy: enemyDamage,
            own: ownDamage,
          }))}
          title="Damage per second"
        />
      </div>
      <Section title="Squads">
        <SquadTable squads={squads} />
      </Section>
      <div className="grid gap-5 @3xl:grid-cols-2">
        <AbilityBreakdown squads={squads} />
        <Kills kills={kills} />
      </div>
      <Section title="Who hit whom the most">
        <MatchupTable matchups={matchups} squads={squads} />
      </Section>
    </div>
  );
};
