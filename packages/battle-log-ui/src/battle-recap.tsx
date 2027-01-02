import {
  bodyNames,
  recapSquads,
  recapWaves,
  teamTotals,
} from "@hoh-tools/battle-log/recap";
import type { TeamTotals, UnitRecap } from "@hoh-tools/battle-log/recap";
import type {
  BattleDetails,
  BattleSummary,
} from "@hoh-tools/battle-log/record";
import type { Side } from "@hoh-tools/battle-log/replay-stats";
import { cn } from "@hoh-tools/ui/lib/utils";
import { useMemo } from "react";

import {
  formatAmount,
  formatClock,
  formatExact,
  formatShare,
} from "./format.ts";
import { HeroLabel } from "./hero-label.tsx";
import { RecapTable } from "./recap-table.tsx";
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
  const squads = useMemo(
    () =>
      totals === null
        ? null
        : { enemy: recapSquads(totals.enemies), own: recapSquads(totals.own) },
    [totals]
  );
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
      {squads !== null && (
        <Section title="Squads">
          <RecapTable {...squads} />
        </Section>
      )}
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
