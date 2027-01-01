import { BUILDING_DATA } from "@hoh-tools/gamedata/buildings";
import type { TimerKind } from "@hoh-tools/gamedata/proto/city-events";
import { Button } from "@hoh-tools/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@hoh-tools/ui/components/dropdown-menu";
import { SlidersHorizontal } from "lucide-react";

import { LEAD_MINUTES } from "@/lib/alerts/settings";
import type { AlertRule } from "@/lib/alerts/settings";

const MINUTES_PER_HOUR = 60;

const PRODUCERS = Object.entries(BUILDING_DATA.producers).toSorted(
  ([, left], [, right]) => left.localeCompare(right)
);

const leadLabel = (minutes: number): string => {
  if (minutes === 0) {
    return "When it finishes";
  }
  return minutes < MINUTES_PER_HOUR
    ? `${minutes} min before`
    : `${minutes / MINUTES_PER_HOUR} h before`;
};

/** With or without an entry. */
export const toggled = (
  entries: readonly string[] | undefined,
  entry: string,
  isIncluded: boolean
): string[] => {
  const others = (entries ?? []).filter((other) => other !== entry);
  return isIncluded ? [...others, entry] : others;
};

/** "5 min before · without Farms, Homes"; null when nothing differs from the defaults. */
export const optionsSummary = ({
  leadMinutes = 0,
  mutedTypes = [],
}: AlertRule): string | null => {
  const muted = PRODUCERS.filter(([type]) => mutedTypes.includes(type));
  const parts = [
    ...(leadMinutes === 0 ? [] : [leadLabel(leadMinutes)]),
    ...(muted.length === 0
      ? []
      : [`without ${muted.map(([, name]) => name).join(", ")}`]),
  ];
  return parts.length === 0 ? null : parts.join(" · ");
};

/** When an alert comes, and which buildings' productions it is about. */
export const AlertOptions = ({
  description,
  kind,
  onChange,
  rule,
}: {
  /** The alert, in words. */
  description: string;
  kind: TimerKind;
  onChange: (update: (rule: AlertRule) => AlertRule) => void;
  rule: AlertRule;
}) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={
        <Button
          aria-label={`Options: ${description}`}
          size="icon-sm"
          title="Options"
          variant="ghost"
        />
      }
    >
      <SlidersHorizontal aria-hidden />
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-56">
      <DropdownMenuGroup>
        <DropdownMenuLabel>Alert me</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          onValueChange={(leadMinutes: number) => {
            onChange((current) => ({ ...current, leadMinutes }));
          }}
          value={rule.leadMinutes ?? 0}
        >
          {LEAD_MINUTES.map((minutes) => (
            <DropdownMenuRadioItem key={minutes} value={minutes}>
              {leadLabel(minutes)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuGroup>
      {kind === "production" && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Buildings</DropdownMenuLabel>
            {PRODUCERS.map(([type, name]) => (
              <DropdownMenuCheckboxItem
                checked={!(rule.mutedTypes ?? []).includes(type)}
                key={type}
                onCheckedChange={(isOn) => {
                  onChange((current) => ({
                    ...current,
                    mutedTypes: toggled(current.mutedTypes, type, !isOn),
                  }));
                }}
              >
                {name}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuGroup>
        </>
      )}
    </DropdownMenuContent>
  </DropdownMenu>
);
