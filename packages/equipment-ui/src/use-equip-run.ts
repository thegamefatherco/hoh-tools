import { heroName, slotName } from "@hoh-tools/equipment/data";
import { useEffect, useRef, useState } from "react";

import { runEquip } from "./equip-plan.ts";
import type { EquipMove, EquipOutcome } from "./equip-plan.ts";
import { errorText } from "./game-actions.ts";
import type { GameActions } from "./game-actions.ts";

export type EquipRunState =
  | { status: "idle" }
  | { done: number; isStopping: boolean; status: "running"; total: number }
  | { isError: boolean; message: string; status: "over" };

export interface EquipRun {
  start: (moves: readonly EquipMove[]) => void;
  state: EquipRunState;
  /** Ends the run after the piece being equipped. */
  stop: () => void;
}

const pieces = (count: number): string =>
  `${count} ${count === 1 ? "piece" : "pieces"}`;

const outcomeText = (outcome: EquipOutcome, total: number): string => {
  if (outcome.status === "done") {
    return `Equipped ${pieces(outcome.done)}.`;
  }
  const progress = `Equipped ${outcome.done} of ${pieces(total)}.`;
  if (outcome.status === "stopped") {
    return `Stopped. ${progress}`;
  }
  const { heroId, slot } = outcome.failed;
  return `${progress} Stopped at ${heroName(heroId)}'s ${slotName(slot)}, which may be empty now: ${errorText(outcome.error)}`;
};

/** Equips pieces one by one. The moves are fixed at the start: the plan changes as items move. */
export const useEquipRun = ({
  actions,
  onChanged,
  server,
}: {
  actions: GameActions | undefined;
  onChanged: (server: string) => void;
  server: string | null;
}): EquipRun => {
  const [state, setState] = useState<EquipRunState>({ status: "idle" });
  const running = useRef<AbortController | null>(null);

  // Leaving the tool ends the run after the current piece.
  useEffect(
    () => () => {
      running.current?.abort();
    },
    []
  );

  const start = (moves: readonly EquipMove[]): void => {
    if (
      actions === undefined ||
      server === null ||
      running.current !== null ||
      moves.length === 0
    ) {
      return;
    }
    const controller = new AbortController();
    running.current = controller;
    const total = moves.length;
    const run = async (): Promise<void> => {
      setState({ done: 0, isStopping: false, status: "running", total });
      const outcome = await runEquip(moves, {
        actions,
        onProgress: (done) => {
          setState({
            done,
            isStopping: controller.signal.aborted,
            status: "running",
            total,
          });
        },
        server,
        signal: controller.signal,
      });
      running.current = null;
      setState({
        isError: outcome.status === "failed",
        message: outcomeText(outcome, total),
        status: "over",
      });
      // A failed run may still have taken a piece off.
      onChanged(server);
    };
    void run();
  };

  return {
    start,
    state,
    stop: () => {
      running.current?.abort();
      setState((current) =>
        current.status === "running"
          ? { ...current, isStopping: true }
          : current
      );
    },
  };
};
