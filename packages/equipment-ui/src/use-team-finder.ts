import type { Battle } from "@hoh-tools/battles/data";
import type { OwnedHero, OwnedItem } from "@hoh-tools/equipment/model";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { TeamSetup } from "./team-model.ts";
import { runTeamSearch, searchTeams } from "./team-search.ts";
import type { SearchResult } from "./team-search.ts";

export type FinderState =
  | { status: "idle" }
  | { status: "running" }
  | { result: SearchResult; status: "done" }
  | { message: string; status: "failed" };

const IDLE: FinderState = { status: "idle" };

export interface TeamFinder {
  start: () => void;
  state: FinderState;
  /** Ends the search with the best teams found so far. */
  stop: () => void;
}

/**
 * Runs the team search for a battle. Results belong to the battle, items and options they were
 * found with and go away when one of those changes; placing heroes keeps them, so several teams
 * can be tried in turn.
 */
export const useTeamFinder = (
  battle: Battle,
  setup: TeamSetup,
  heroes: readonly OwnedHero[],
  items: readonly OwnedItem[]
): TeamFinder => {
  // The options by value: a setup read back from storage has new but equal arrays.
  const options = JSON.stringify([
    setup.allowTaking,
    setup.balanced,
    setup.disabled.toSorted(),
    setup.keepPlaced,
    setup.mode,
    setup.stageId,
    setup.statPriorities,
  ]);
  // A new object, so a new set of results, whenever something the teams depend on changes.
  const inputs = useMemo(
    () => ({ battle, heroes, items, options }),
    [battle, heroes, items, options]
  );
  const [entry, setEntry] = useState<{
    for: object | null;
    state: FinderState;
  }>({ for: null, state: IDLE });
  const running = useRef<{
    controller: AbortController;
    inputs: object;
  } | null>(null);

  // Stop a search whose inputs are gone, or whose panel is.
  useEffect(() => {
    if (running.current?.inputs !== inputs) {
      running.current?.controller.abort();
    }
  }, [inputs]);
  useEffect(
    () => () => {
      running.current?.controller.abort();
    },
    []
  );

  const start = useCallback(() => {
    running.current?.controller.abort();
    const controller = new AbortController();
    running.current = { controller, inputs };
    const show = (state: FinderState): void => {
      // A newer search, if any, owns the panel now.
      if (running.current?.controller === controller) {
        setEntry({ for: inputs, state });
      }
    };
    const run = async (): Promise<void> => {
      show({ status: "running" });
      try {
        const result = await runTeamSearch(
          searchTeams(battle, setup, heroes, items),
          { signal: controller.signal }
        );
        show({ result, status: "done" });
      } catch (error) {
        show({
          message: error instanceof Error ? error.message : String(error),
          status: "failed",
        });
      }
    };
    void run();
  }, [battle, heroes, inputs, items, setup]);

  const stop = useCallback(() => {
    running.current?.controller.abort();
  }, []);

  return { start, state: entry.for === inputs ? entry.state : IDLE, stop };
};
