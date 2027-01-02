import { FACTOR_NAMES } from "@hoh-tools/battles/tuning";
import type { Factor, FactorId } from "@hoh-tools/battles/tuning";
import { statName } from "@hoh-tools/equipment/data";
import type { Weights } from "@hoh-tools/equipment/data";
import { Disclosure } from "@hoh-tools/ui/components/disclosure";
import { cn } from "@hoh-tools/ui/lib/utils";

import type { TunedHero } from "./team-model.ts";

const PERCENT = 100;
/** Multipliers this close to 1 are left out of the list. */
const SHOWN_CHANGE = 0.01;

const multiplierText = (multiplier: number): string => {
  const change = Math.round((multiplier - 1) * PERCENT);
  return `${change > 0 ? "+" : ""}${change}%`;
};

/** "Attack +20%, Defense −10%" for the stats the hero has weights in. */
const factorChanges = (factor: Factor, weighted: ReadonlySet<string>): string =>
  Object.entries(factor.multipliers)
    .filter(
      ([stat, multiplier]) =>
        weighted.has(stat) && Math.abs(multiplier - 1) > SHOWN_CHANGE
    )
    .map(
      ([stat, multiplier]) => `${statName(stat)} ${multiplierText(multiplier)}`
    )
    .join(", ");

/** Matchups this close to even are not worth flagging. */
const EVEN = 0.02;

const matchupText = (value: number): string =>
  `${Math.round(value * PERCENT)}%`;

/** What the colours of the enemies mean for a hero; nothing when they aren't known. */
export const Matchup = ({ matchup }: { matchup: TunedHero["matchup"] }) => {
  if (matchup === null) {
    return null;
  }
  const { dealt, taken } = matchup;
  return (
    <span className="flex gap-2 tabular-nums">
      <span
        className={cn(
          dealt > 1 + EVEN && "text-positive",
          dealt < 1 - EVEN && "text-red-700 dark:text-red-400"
        )}
        title="Damage dealt to these enemies, from colours"
      >
        Deals {matchupText(dealt)}
      </span>
      <span
        className={cn(
          taken < 1 - EVEN && "text-positive",
          taken > 1 + EVEN && "text-red-700 dark:text-red-400"
        )}
        title="Damage taken from these enemies, from colours"
      >
        Takes {matchupText(taken)}
      </span>
    </span>
  );
};

const FactorList = ({
  disabled,
  factors,
  weights,
}: {
  disabled: ReadonlySet<FactorId>;
  factors: readonly Factor[];
  weights: Weights;
}) => {
  const weighted = new Set(
    Object.entries(weights)
      .filter(([, weight]) => weight !== 0)
      .map(([stat]) => stat)
  );
  const shown = factors.filter(
    (factor) => factorChanges(factor, weighted) !== ""
  );
  if (shown.length === 0) {
    return (
      <p className="text-muted-foreground">
        The encounter changes nothing for this hero.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-1">
      {shown.map((factor) => (
        <li
          className={cn(
            disabled.has(factor.id) && "text-muted-foreground line-through"
          )}
          key={factor.id}
        >
          <span className="font-medium">{FACTOR_NAMES[factor.id]}</span>:{" "}
          {factor.reason}.{" "}
          <span className="text-muted-foreground">
            {factorChanges(factor, weighted)}
          </span>
        </li>
      ))}
    </ul>
  );
};

/** Why the battle changes what counts for a hero, folded away. */
export const EncounterTuning = ({
  disabled,
  factors,
  weights,
}: {
  disabled: ReadonlySet<FactorId>;
  factors: readonly Factor[];
  /** The hero's weights: stats without one are left out. */
  weights: Weights;
}) => (
  <Disclosure contentClassName="pt-1" label="Encounter tuning">
    <FactorList disabled={disabled} factors={factors} weights={weights} />
  </Disclosure>
);
