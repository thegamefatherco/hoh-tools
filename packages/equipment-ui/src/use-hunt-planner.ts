import type { HuntTier } from "@hoh-tools/battles/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { HuntStart } from "./hunt-model.ts";
import { searchHunt } from "./hunt-search.ts";
import type { HuntPlan } from "./hunt-search.ts";
import { runInSlices } from "./run-search.ts";

export type PlannerState =
  | { status: "idle" }
  | { progress: number; status: "running" }
  | {
      /** The heroes, gear or start changed since: the plan may be out of date. */
      isStale: boolean;
      /** Stopped before the search was over. */
      isPartial: boolean;
      plan: HuntPlan;
      status: "done";
    }
  | { message: string; status: "failed" };

type RunState =
  | { progress: number; status: "running" }
  | { inputs: string; isPartial: boolean; plan: HuntPlan; status: "done" }
  | { message: string; status: "failed" };

export interface HuntPlanner {
  start: () => void;
  state: PlannerState;
  /** Ends the search with the best plan found so far. */
  stop: () => void;
}

interface Entry {
  run: RunState;
  scope: string;
}

const scopeOf = (server: string, tier: HuntTier): string =>
  `${server}:${tier.tier}`;

/** The last finished plan, kept while the player visits another tool. */
let lastPlan: { entry: Entry; server: string; tier: HuntTier } | null = null;

/** The tier of the plan kept for a server, if there is one. */
export const lastPlannedTier = (server: string): HuntTier | undefined =>
  lastPlan?.server === server ? lastPlan.tier : undefined;

/**
 * Plans a tier on demand. A plan stays on screen while the player fights through it, which
 * changes the start and the heroes, or visits another tool; it goes away with its tier or server.
 */
export const useHuntPlanner = (
  server: string,
  tier: HuntTier,
  start: HuntStart,
  heroes: readonly OwnedHero[],
  items: readonly OwnedItem[]
): HuntPlanner => {
  const scope = scopeOf(server, tier);
  // By value: the same heroes read again are new but equal objects.
  const inputs = useMemo(
    () => JSON.stringify([heroes, items, start.from, [...start.freeFrom]]),
    [heroes, items, start]
  );
  const [entry, setEntry] = useState<Entry | null>(
    () => lastPlan?.entry ?? null
  );
  const running = useRef<{ controller: AbortController; scope: string } | null>(
    null
  );

  // Stop a search whose tier is gone, or whose panel is.
  useEffect(() => {
    if (running.current !== null && running.current.scope !== scope) {
      running.current.controller.abort();
      // Its partial plan belongs to the old tier: don't keep it as the last plan.
      running.current = null;
    }
  }, [scope]);
  useEffect(
    () => () => {
      running.current?.controller.abort();
    },
    []
  );

  const run = useCallback(() => {
    running.current?.controller.abort();
    const own = new AbortController();
    running.current = { controller: own, scope };
    const show = (next: RunState): void => {
      // A newer search, if any, owns the panel now.
      if (running.current?.controller === own) {
        const shown = { run: next, scope };
        setEntry(shown);
        if (next.status === "done") {
          lastPlan = { entry: shown, server, tier };
        }
      }
    };
    const plan = async (): Promise<void> => {
      show({ progress: 0, status: "running" });
      try {
        const outcome = await runInSlices(
          searchHunt({ heroes, items, start, tier }),
          {
            onState: ({ progress }) => {
              show({ progress, status: "running" });
            },
            signal: own.signal,
          }
        );
        const found = outcome.isDone ? outcome.result : outcome.state?.plan();
        if (found !== undefined) {
          show({
            inputs,
            isPartial: !outcome.isDone,
            plan: found,
            status: "done",
          });
        }
      } catch (error) {
        show({
          message: error instanceof Error ? error.message : String(error),
          status: "failed",
        });
      }
    };
    void plan();
  }, [heroes, inputs, items, scope, server, start, tier]);

  const stop = useCallback(() => {
    running.current?.controller.abort();
  }, []);

  if (entry === null || entry.scope !== scope) {
    return { start: run, state: { status: "idle" }, stop };
  }
  return {
    start: run,
    state:
      entry.run.status === "done"
        ? { ...entry.run, isStale: entry.run.inputs !== inputs }
        : entry.run,
    stop,
  };
};
