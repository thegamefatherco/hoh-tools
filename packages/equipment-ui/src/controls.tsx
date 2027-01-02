import type { StatMode } from "@hoh-tools/equipment/stats";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@hoh-tools/ui/components/empty";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@hoh-tools/ui/components/toggle-group";

import { pressedOption } from "./segmented-option.ts";
import type { SegmentedOption } from "./segmented-option.ts";

/** Combobox input changes that come from typing, not from picking an item. */
export const TYPED_REASONS: ReadonlySet<string> = new Set([
  "input-change",
  "input-clear",
  "clear-press",
]);

/** Scoring modes, shared by the advisor and the team optimizer. */
export const MODES: readonly {
  description: string;
  id: StatMode;
  label: string;
}[] = [
  {
    description: "Score items as they are now",
    id: "current",
    label: "As is",
  },
  {
    description:
      "Score items with the main stat at max level. Unlocked subs keep their roll; locked subs use the game's estimate",
    id: "potential",
    label: "Levelled",
  },
];

/** A row of buttons where exactly one is on. */
export const Segmented = <T extends string | number>({
  label,
  onChange,
  options,
  value,
}: {
  label: string;
  onChange: (value: T) => void;
  options: readonly SegmentedOption<T>[];
  value: T;
}) => (
  <ToggleGroup
    aria-label={label}
    className="flex-wrap"
    onValueChange={(pressed) => {
      const next = pressedOption(options, pressed);
      if (next !== undefined) {
        onChange(next.id);
      }
    }}
    size="sm"
    spacing={1}
    value={[String(value)]}
  >
    {options.map((option) => (
      <ToggleGroupItem
        key={option.id}
        title={option.description}
        value={String(option.id)}
      >
        {option.label}
      </ToggleGroupItem>
    ))}
  </ToggleGroup>
);

export const NoData = () => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>No equipment yet</EmptyTitle>
      <EmptyDescription>
        Open or reload the game in this browser: your equipment and heroes are
        read when it loads, then kept up to date as you equip, sell and level
        up.
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);
