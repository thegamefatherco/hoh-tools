import { FACTOR_IDS, FACTOR_NAMES } from "@hoh-tools/battles/tuning";
import type { FactorId } from "@hoh-tools/battles/tuning";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import { Label } from "@hoh-tools/ui/components/label";
import { Toggle } from "@hoh-tools/ui/components/toggle";
import { useId } from "react";

import { toggle } from "./filters.ts";

const FACTOR_HINTS: Readonly<Record<FactorId, string>> = {
  color:
    "Colour advantage: more offence when you hit harder, more survival when you get hit harder",
  objective:
    "Timed battles favour offence; battles lost by a gate or ally favour survival less",
  targets:
    "Many enemies favour AoE damage, bosses and lone enemies favour single-target damage",
  waves: "Health carries over between waves; starting focus only helps once",
  weakness: "Enemy weaknesses to Burn, Poison or Bleed favour damage-over-time",
};

/** Whether gear may come off other heroes. */
export const TakingOption = ({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) => {
  const id = useId();
  return (
    <span className="flex items-center gap-2">
      <Checkbox checked={checked} id={id} onCheckedChange={onChange} />
      <Label htmlFor={id}>{label}</Label>
    </span>
  );
};

/** What about the battle may change the weights. */
export const TuningToggles = ({
  disabled,
  onChange,
}: {
  /** The factors switched off. */
  disabled: readonly FactorId[];
  onChange: (disabled: FactorId[]) => void;
}) => (
  <div
    aria-label="Encounter tuning"
    className="flex flex-wrap items-center gap-1"
    role="group"
  >
    <span className="text-muted-foreground">Tuning:</span>
    {FACTOR_IDS.map((id) => (
      <Toggle
        className="data-pressed:border-primary data-pressed:bg-primary/15"
        key={id}
        onPressedChange={() => {
          onChange(toggle(disabled, id));
        }}
        pressed={!disabled.includes(id)}
        size="sm"
        title={FACTOR_HINTS[id]}
        variant="outline"
      >
        {FACTOR_NAMES[id]}
      </Toggle>
    ))}
  </div>
);
