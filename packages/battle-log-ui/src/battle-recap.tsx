import { abilityName } from "@hoh-tools/battle-log/names";
import {
  bodyNames,
  recapSquads,
  recapWaves,
  teamTotals,
} from "@hoh-tools/battle-log/recap";
import type {
  SquadRecap,
  TeamTotals,
  UnitRecap,
} from "@hoh-tools/battle-log/recap";
import type {
  BattleDetails,
  BattleSummary,
} from "@hoh-tools/battle-log/record";
import type { Side } from "@hoh-tools/battle-log/replay-stats";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@hoh-tools/ui/components/table";
import { cn } from "@hoh-tools/ui/lib/utils";

import {
  formatAmount,
  formatClock,
  formatExact,
  formatShare,
} from "./format.ts";
import { HeroLabel } from "./hero-label.tsx";
import { Section } from "./replay-statistics.tsx";
import { ShareBar } from "./share-bar.tsx";

const MS_PER_SECOND = 1000;
const SIDES = [
  { label: "Your side", side: "own" },
  { label: "Enemy", side: "enemy" },
] as const satisfies { label: string; side: Side }[];

const TeamCard = ({
  label,
  seconds,
  side,
  totals,
}: {
  label: string;
  /** Null when the game didn't tell how long it took. */
  seconds: number | null;
  side: Side;
  totals: TeamTotals;
}) => {
  const facts = [
    { label: "Damage", value: formatExact(totals.dealt) },
    ...(seconds === null || seconds === 0
      ? []
      : [
          {
            label: "Per second",
            value: formatAmount(totals.dealt / seconds),
          },
        ]),
    { label: "Healed", value: formatExact(totals.healed) },
  ];
  return (
    <div className="border-border grid content-start gap-2 border p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums">
          {formatShare(totals.health)}{" "}
          <span className="text-muted-foreground">health left</span>
        </span>
      </div>
      <ShareBar share={totals.health} side={side} />
      <dl className="grid grid-cols-3 gap-2">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className="tabular-nums">{fact.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

const abilityList = (abilities: SquadRecap["abilities"]): string =>
  abilities.map(({ count, id }) => `${count}× ${abilityName(id)}`).join(", ");

const SquadTable = ({
  rows,
  side,
}: {
  rows: readonly SquadRecap[];
  side: Side;
}) => {
  const most = Math.max(1, ...rows.map(({ dealt }) => dealt));
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Squad</TableHead>
          <TableHead className="min-w-32">Damage</TableHead>
          <TableHead className="text-right" title="Of the whole side's damage">
            Share
          </TableHead>
          <TableHead className="text-right">Taken</TableHead>
          <TableHead className="text-right">Healed</TableHead>
          <TableHead>Abilities used</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.key}>
            <TableCell>
              {row.heroId === null ? (
                row.name
              ) : (
                <HeroLabel unitId={row.heroId} />
              )}
              {row.support !== null && (
                <span className="text-muted-foreground block">
                  with {row.support.name}
                </span>
              )}
            </TableCell>
            <TableCell
              title={
                row.support === null
                  ? formatExact(row.dealt)
                  : `${formatExact(row.dealt)}, of which ${row.support.name} ${formatExact(row.support.dealt)}`
              }
            >
              <span className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-center gap-2">
                <ShareBar share={row.dealt / most} side={side} />
                <span className="text-right tabular-nums">
                  {formatAmount(row.dealt)}
                </span>
              </span>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatShare(row.share)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatAmount(row.taken)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatAmount(row.healed)}
            </TableCell>
            <TableCell className="text-muted-foreground min-w-48 whitespace-normal">
              {row.abilities.length === 0 ? "None" : abilityList(row.abilities)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};

const UnitRow = ({ side, unit }: { side: Side; unit: UnitRecap }) => {
  const [before, after] = unit.health;
  const [standing, left] = unit.alive;
  return (
    <li className="grid gap-0.5">
      <span className="flex items-baseline justify-between gap-2">
        <span
          className={cn(
            "min-w-0 truncate",
            after === 0 && "text-muted-foreground line-through"
          )}
        >
          {unit.isHero ? (
            <HeroLabel unitId={unit.unitId} />
          ) : (
            `${left ?? standing} of ${standing} ${unit.name}`
          )}
        </span>
        <span className="text-muted-foreground shrink-0 tabular-nums">
          {formatAmount(before)}
          {after !== null && ` → ${formatAmount(after)}`}
        </span>
      </span>
      <ShareBar
        share={before === 0 ? 0 : (after ?? before) / before}
        side={side}
      />
    </li>
  );
};

/** A battle from what is known at the end of each wave. */
export const BattleRecap = ({
  details,
  summary,
}: {
  details: BattleDetails;
  summary: BattleSummary;
}) => {
  const { inputs, totals } = details;
  const waves = recapWaves(details);
  const names = bodyNames(details);
  const teams = totals === null ? null : teamTotals(totals);
  const squads =
    totals === null
      ? null
      : { enemy: recapSquads(totals.enemies), own: recapSquads(totals.own) };
  return (
    <div className="grid gap-5">
      {teams !== null && (
        <div className="grid gap-3 @xl:grid-cols-2">
          {SIDES.map(({ label, side }) => (
            <TeamCard
              key={side}
              label={label}
              seconds={summary.duration ?? null}
              side={side}
              totals={side === "own" ? teams.own : teams.enemies}
            />
          ))}
        </div>
      )}
      {squads !== null &&
        SIDES.map(({ label, side }) => (
          <Section key={side} title={label}>
            <SquadTable rows={squads[side]} side={side} />
          </Section>
        ))}
      {inputs.length > 0 && (
        <Section title="What you did">
          <ol className="grid gap-1">
            {inputs.map(({ at, bodyId, kind }) => (
              <li className="flex gap-2" key={`${at}-${bodyId}`}>
                <span className="text-muted-foreground shrink-0 tabular-nums">
                  {formatClock(at * MS_PER_SECOND)}
                </span>
                {kind === "auto"
                  ? "Switched auto battle"
                  : `Used the ability of ${names.get(bodyId ?? -1) ?? "a hero"}`}
              </li>
            ))}
          </ol>
        </Section>
      )}
      {waves.map((wave, index) => (
        <Section
          // Waves have nothing else to tell them apart, and never change places.
          // oxlint-disable-next-line no-array-index-key
          key={index}
          title={
            waves.length === 1
              ? "Health, from start to end"
              : `Wave ${index + 1}: health, from start to end`
          }
        >
          <div className="grid gap-x-6 gap-y-3 @xl:grid-cols-2">
            {SIDES.map(({ label, side }) => {
              const units = side === "own" ? wave.own : wave.enemies;
              return units.length === 0 ? null : (
                <ul
                  aria-label={label}
                  className="grid content-start gap-2"
                  key={side}
                >
                  {units.map((unit) => (
                    <UnitRow key={unit.key} side={side} unit={unit} />
                  ))}
                </ul>
              );
            })}
          </div>
        </Section>
      ))}
    </div>
  );
};
