import { abilityName } from "@hoh-tools/battle-log/names";
import { replayStats } from "@hoh-tools/battle-log/replay-stats";
import type {
  ReplayStats,
  Side,
  SquadStats,
} from "@hoh-tools/battle-log/replay-stats";
import type { Timeline } from "@hoh-tools/battle-log/timeline";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hoh-tools/ui/components/table";
import { useId, useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  formatAmount,
  formatClock,
  formatExact,
  formatSeconds,
  formatShare,
} from "./format.ts";
import { HeroLabel } from "./hero-label.tsx";
import { LineChart } from "./line-chart.tsx";
import { ShareBar } from "./share-bar.tsx";
import { SideDot } from "./side-dot.tsx";

const MS_PER_SECOND = 1000;
/** Counted damage this far from the game's own count is worth a warning. */
const MAX_MISMATCH = 0.02;
const MAX_MATCHUPS = 12;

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
      <h4 className="font-medium" id={id}>
        {title}
      </h4>
      {children}
    </section>
  );
};

const SquadName = ({ heroId, name, side }: SquadStats) => (
  <span className="flex items-center gap-1.5">
    <SideDot side={side} />
    {heroId === null ? name : <HeroLabel unitId={heroId} />}
  </span>
);

const share = (part: number, whole: number): string =>
  whole === 0 ? "–" : formatShare(part / whole);

const COLUMNS: readonly {
  label: string;
  title: string;
  value: (squad: SquadStats) => string;
}[] = [
  {
    label: "Healed",
    title: "Health given back to anybody",
    value: ({ healed }) => formatAmount(healed),
  },
  {
    label: "Taken",
    title: "Damage taken",
    value: ({ taken }) => formatAmount(taken),
  },
  {
    label: "Crits",
    title: "Basic attacks that were critical",
    value: ({ attacks, crits }) => share(crits, attacks),
  },
  {
    label: "Dodged",
    title: "Attacks on them that missed",
    value: ({ dodged }) => formatExact(dodged),
  },
  {
    label: "Casts",
    title: "Times an ability was used",
    value: ({ casts }) => formatExact(casts),
  },
  {
    label: "First cast",
    title: "When an ability was used for the first time",
    value: ({ firstCast }) =>
      firstCast === null ? "–" : formatClock(firstCast),
  },
  {
    label: "Disabled",
    title: "Time stunned, frozen, charmed or taunted, of all of them together",
    value: ({ controlled }) => formatSeconds(controlled / MS_PER_SECOND),
  },
  {
    label: "Lived",
    title: "How long the last of them stood",
    value: ({ aliveFor, isAlive }) =>
      isAlive ? "To the end" : formatSeconds(aliveFor / MS_PER_SECOND),
  },
];

const SquadTable = ({ squads }: { squads: readonly SquadStats[] }) => {
  const most = Math.max(1, ...squads.map(({ dealt }) => dealt));
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Squad</TableHead>
          <TableHead className="min-w-32">Damage</TableHead>
          {COLUMNS.map(({ label, title }) => (
            <TableHead className="text-right" key={label} title={title}>
              {label}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {squads.map((squad) => (
          <TableRow key={squad.key}>
            <TableCell>
              <SquadName {...squad} />
            </TableCell>
            <TableCell title={formatExact(squad.dealt)}>
              <span className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-2">
                <ShareBar share={squad.dealt / most} side={squad.side} />
                <span className="text-right tabular-nums">
                  {formatAmount(squad.dealt)}
                </span>
              </span>
            </TableCell>
            {COLUMNS.map(({ label, value }) => (
              <TableCell className="text-right tabular-nums" key={label}>
                {value(squad)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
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
  const most = Math.max(1, ...squad.sources.map(({ dealt }) => dealt));
  return (
    <Section title="Damage and healing by ability">
      <NativeSelect
        aria-label="Squad"
        onChange={({ target }) => {
          setKey(target.value);
        }}
        size="sm"
        value={squad.key}
      >
        {(["own", "enemy"] as const).map((side) => (
          <NativeSelectOptGroup
            key={side}
            label={side === "own" ? "Your side" : "Enemy"}
          >
            {squads
              .filter((entry) => entry.side === side)
              .map((entry) => (
                <NativeSelectOption key={entry.key} value={entry.key}>
                  {entry.name}
                </NativeSelectOption>
              ))}
          </NativeSelectOptGroup>
        ))}
      </NativeSelect>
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

const Matchups = ({
  matchups,
  squads,
}: Pick<ReplayStats, "matchups" | "squads">) => {
  const byKey = new Map(squads.map((squad) => [squad.key, squad]));
  return (
    <Section title="Who hit whom the most">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>From</TableHead>
            <TableHead>To</TableHead>
            <TableHead className="text-right">Damage</TableHead>
            <TableHead className="text-right">Hits</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {matchups.slice(0, MAX_MATCHUPS).map(({ from, hits, to, total }) => {
            const attacker = byKey.get(from);
            const target = byKey.get(to);
            return attacker === undefined || target === undefined ? null : (
              <TableRow key={`${from}>${to}`}>
                <TableCell>
                  <SquadName {...attacker} />
                </TableCell>
                <TableCell>
                  <SquadName {...target} />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatAmount(total)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatExact(hits)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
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
      <Matchups matchups={matchups} squads={squads} />
    </div>
  );
};
