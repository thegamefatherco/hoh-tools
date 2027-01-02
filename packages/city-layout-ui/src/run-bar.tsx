import { Button } from "@hoh-tools/ui/components/button";
import { Progress } from "@hoh-tools/ui/components/progress";
import { Play, Square } from "lucide-react";

import type { RunState } from "./use-city-layout";

const PERCENT = 100;

const statusOf = (
  run: RunState,
  canContinue: boolean,
  inventoryCount: number
): string => {
  if (run.running) {
    return `Searching… ${Math.round(run.fraction * PERCENT)}% · ${run.where}`;
  }
  if (canContinue && inventoryCount > 0) {
    return `Continue places the ${inventoryCount} ${inventoryCount === 1 ? "building" : "buildings"} in the inventory and keeps pinned ones where they are.`;
  }
  return run.message;
};

/** Starts and stops the search. It stays in view: everything else on the page prepares it. */
export const RunBar = ({
  canContinue,
  inventoryCount,
  onStart,
  onStop,
  run,
}: {
  canContinue: boolean;
  /** Buildings off the map, waiting in the inventory. */
  inventoryCount: number;
  onStart: (warm: boolean) => void;
  onStop: () => void;
  run: RunState;
}) => (
  <div
    aria-label="Search"
    className="bg-background sticky top-0 z-20 flex flex-col gap-2 py-2 @4xl:static @4xl:py-0"
    role="group"
  >
    <div className="flex flex-wrap items-center gap-2">
      {/* One button for both, so that focus stays on it. */}
      <Button
        onClick={() => {
          if (run.running) {
            onStop();
          } else {
            onStart(false);
          }
        }}
        variant={run.running ? "outline" : "default"}
      >
        {run.running ? (
          <Square aria-hidden data-icon="inline-start" />
        ) : (
          <Play aria-hidden data-icon="inline-start" />
        )}
        {run.running ? "Stop" : "Optimize"}
      </Button>
      <Button
        disabled={run.running || !canContinue}
        onClick={() => {
          onStart(true);
        }}
        title="Start from the layout on the map: pins stay, the inventory gets placed"
        variant="outline"
      >
        Continue
      </Button>
      <p
        aria-live="polite"
        className="text-muted-foreground min-w-0 flex-1 basis-48 text-xs"
      >
        {statusOf(run, canContinue, inventoryCount)}
      </p>
    </div>
    <Progress
      aria-label="Search progress"
      // Keeps its place, so that the page doesn't move when a search starts.
      className={run.running ? undefined : "invisible"}
      value={Math.round(run.fraction * PERCENT)}
    />
  </div>
);
