import { statName } from "@hoh-tools/equipment/data";
import type { OwnedHero } from "@hoh-tools/equipment/model";
import { Button } from "@hoh-tools/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@hoh-tools/ui/components/collapsible";
import { cn } from "@hoh-tools/ui/lib/utils";
import { ChevronDown, RotateCcw } from "lucide-react";

import { Segmented } from "./controls.tsx";
import {
  DEFAULT_STAT_LEVEL,
  NO_STAT_LEVELS,
  STAT_LEVELS,
  recommendedStats,
  resetHeroStats,
  setStatLevel,
  statLevel,
} from "./stat-priorities.ts";
import type { StatPriorities } from "./stat-priorities.ts";

const POINT_DIGITS = 1;

const LEVEL_OPTIONS = STAT_LEVELS.map(({ id, label, multiplier }) => ({
  description:
    id === DEFAULT_STAT_LEVEL
      ? "As the game recommends"
      : `Counts ×${multiplier} next to the game's recommendation`,
  id,
  label,
}));

/**
 * How much each stat counts when gear is picked for a hero: starts at the game's recommendation,
 * most recommended first. The order stays the game's, so rows don't move while being changed.
 */
export const StatPriorityEditor = ({
  hero,
  onChange,
  priorities,
  triggerClassName,
}: {
  hero: OwnedHero;
  onChange: (update: (priorities: StatPriorities) => StatPriorities) => void;
  priorities: StatPriorities;
  triggerClassName?: string;
}) => {
  const levels = priorities[hero.id] ?? NO_STAT_LEVELS;
  const stats = recommendedStats(hero);
  const changed = stats.filter(
    ({ stat }) => statLevel(levels, stat) !== DEFAULT_STAT_LEVEL
  ).length;
  const allIgnored = stats.every(
    ({ stat }) => statLevel(levels, stat) === "ignore"
  );
  return (
    <Collapsible>
      <CollapsibleTrigger
        className={cn(
          "group text-muted-foreground hover:text-foreground flex items-center gap-1 outline-none focus-visible:underline",
          triggerClassName
        )}
      >
        <span>
          Stat priorities:{" "}
          {changed === 0 ? (
            "game's recommendation"
          ) : (
            <span className="text-foreground font-medium">
              {changed} changed
            </span>
          )}
        </span>
        <ChevronDown
          aria-hidden
          className="size-4 transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-1 pt-1">
        <p className="text-muted-foreground">
          The number is the game&apos;s points for the stat. Only the
          differences between stats count.
        </p>
        <ul className="flex flex-col">
          {stats.map(({ points, stat }) => (
            <li
              className="flex flex-wrap items-center justify-between gap-x-2"
              key={stat}
            >
              <span className="flex min-w-0 gap-1.5">
                {statName(stat)}
                <span className="text-muted-foreground tabular-nums">
                  {points.toFixed(POINT_DIGITS)}
                </span>
              </span>
              <Segmented
                buttonClassName="px-1.5"
                label={`${statName(stat)} priority`}
                onChange={(level) => {
                  onChange((current) =>
                    setStatLevel(current, hero.id, stat, level)
                  );
                }}
                options={LEVEL_OPTIONS}
                value={statLevel(levels, stat)}
              />
            </li>
          ))}
        </ul>
        {allIgnored && (
          <p className="text-amber-700 dark:text-amber-400">
            Every stat is ignored, so no gear can be suggested.
          </p>
        )}
        <Button
          className="self-start"
          disabled={changed === 0}
          onClick={() => {
            onChange((current) => resetHeroStats(current, hero.id));
          }}
          size="sm"
          variant="ghost"
        >
          <RotateCcw aria-hidden data-icon="inline-start" />
          Reset to the game&apos;s recommendation
        </Button>
      </CollapsibleContent>
    </Collapsible>
  );
};
