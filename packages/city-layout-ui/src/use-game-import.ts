import { importGameCity } from "@hoh-tools/city-layout/game-import";
import type {
  CapturedGameCity,
  GameImport,
} from "@hoh-tools/city-layout/game-import";
import { isEmptySetup } from "@hoh-tools/city-layout/setup";
import { useCallback, useEffect, useMemo } from "react";

import { markImported, markSynced } from "./state";
import { decideSync } from "./sync-decision";
import type { CityLayout } from "./use-city-layout";
import { nameOf } from "./use-city-layout";

export type GameCities = Readonly<Record<string, CapturedGameCity>>;

export interface GameImportState {
  /** Dismisses the pending capture until a newer one arrives. */
  dismiss: () => void;
  /** Replaces the city with the pending capture. */
  importNow: () => void;
  /** A newer city that the player's own changes kept from being applied; null when there's none. */
  pending: CapturedGameCity | null;
}

const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

const importNotice = (result: GameImport, verb: string): string => {
  const parts = [
    `${verb} from your game: ${plural(result.placed, "building")}, ${plural(result.setup.unlocked.length, "expansion")}.`,
  ];
  if (result.unknown.length > 0) {
    parts.push(
      `${plural(result.unknown.length, "building")} this version doesn't know yet ${result.unknown.length === 1 ? "was" : "were"} left out.`
    );
  }
  if (result.needsCulture.length > 0) {
    parts.push(
      `Enter the culture of ${result.needsCulture.map(nameOf).join(", ")}.`
    );
  }
  return parts.join(" ");
};

/**
 * Keeps the optimizer in step with the cities the extension read from the game. A city follows
 * the game until the player changes it; from then on newer captures are only offered.
 */
export const useGameImport = (
  layout: CityLayout,
  gameCities: GameCities | undefined
): GameImportState => {
  const {
    city,
    dispatch,
    dispatchCancelling,
    editing,
    run,
    setup,
    showNotice,
  } = layout;
  const capture = gameCities?.[city.id];
  const isBusy = run.running || editing;
  const decision = useMemo(
    () => decideSync(setup, capture, isBusy),
    [capture, isBusy, setup]
  );

  const apply = useCallback(
    (result: GameImport, capturedAt: number, verb: string): void => {
      dispatchCancelling({
        city: city.id,
        setup: markSynced(capturedAt)(result.setup),
        type: "import-game",
      });
      showNotice(importNotice(result, verb));
    },
    [city.id, dispatchCancelling, showNotice]
  );

  useEffect(() => {
    if (capture === undefined) {
      return;
    }
    if (decision.kind === "mark") {
      dispatch({ type: "update-city", update: markSynced(capture.capturedAt) });
    } else if (decision.kind === "update") {
      const verb = isEmptySetup(setup) ? "Filled" : "Updated";
      apply(decision.result, capture.capturedAt, verb);
    }
  }, [apply, capture, decision, dispatch, setup]);

  const dismiss = useCallback((): void => {
    if (capture !== undefined) {
      dispatch({
        type: "update-city",
        update: markImported(capture.capturedAt),
      });
    }
  }, [capture, dispatch]);

  const importNow = useCallback((): void => {
    const result =
      capture === undefined ? null : importGameCity(capture, setup);
    if (capture !== undefined && result !== null) {
      apply(result, capture.capturedAt, "Imported");
    }
  }, [apply, capture, setup]);

  return {
    dismiss,
    importNow,
    pending: decision.kind === "offer" && capture ? capture : null,
  };
};
