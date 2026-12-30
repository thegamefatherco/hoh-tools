import type { EquipmentSnapshot } from "@hoh-tools/equipment/snapshot";
import type { StatMode } from "@hoh-tools/equipment/stats";
import { Button } from "@hoh-tools/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@hoh-tools/ui/components/empty";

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

/** The server whose snapshot changed last. */
export const latestServer = (
  snapshots: Readonly<Record<string, EquipmentSnapshot>>
): string | null => {
  let best: string | null = null;
  let bestAt = -1;
  for (const [server, snapshot] of Object.entries(snapshots)) {
    if (snapshot.updatedAt > bestAt) {
      best = server;
      bestAt = snapshot.updatedAt;
    }
  }
  return best;
};

/** A row of buttons where exactly one is on. */
export const Segmented = <T extends string | number>({
  buttonClassName,
  label,
  onChange,
  options,
  value,
}: {
  buttonClassName?: string;
  label: string;
  onChange: (value: T) => void;
  options: readonly { description?: string; id: T; label: string }[];
  value: T;
}) => (
  <div aria-label={label} className="flex flex-wrap" role="group">
    {options.map((option) => (
      <Button
        aria-pressed={option.id === value}
        className={buttonClassName}
        key={option.id}
        onClick={() => {
          onChange(option.id);
        }}
        size="sm"
        title={option.description}
        variant={option.id === value ? "secondary" : "ghost"}
      >
        {option.label}
      </Button>
    ))}
  </div>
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
