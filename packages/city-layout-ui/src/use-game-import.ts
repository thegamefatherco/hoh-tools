import { importGameCity } from "@hoh-tools/city-layout/game-import";
import type { CapturedGameCity } from "@hoh-tools/city-layout/game-import";
import type { CitySetup } from "@hoh-tools/city-layout/setup";
import { useCallback, useEffect } from "react";

import { markImported } from "./state";
import type { CityLayout } from "./use-city-layout";
import { nameOf } from "./use-city-layout";

export type GameCities = Readonly<Record<string, CapturedGameCity>>;

export interface GameImportState {
  /** Dismisses the pending capture until a newer one arrives. */
  dismiss: () => void;
  /** Replaces the city with the pending capture. */
  importNow: () => void;
  /** A capture newer than the city's setup, waiting for the player; null when there's none. */
  pending: CapturedGameCity | null;
}

const isEmpty = (setup: CitySetup): boolean =>
  setup.inv.length === 0 &&
  setup.unlocked.length === 0 &&
  setup.result === null;

const plural = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

const importNotice = (
  result: NonNullable<ReturnType<typeof importGameCity>>,
  verb: string
): string => {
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
 * Keeps the optimizer in step with the cities the extension read from the game: an empty city
 * fills itself, a city with a setup gets a banner for every newer capture.
 */
export const useGameImport = (
  layout: CityLayout,
  gameCities: GameCities | undefined
): GameImportState => {
  const { city, dispatch, dispatchCancelling, run, setup, showNotice } = layout;
  const capture = gameCities?.[city.id];
  const isNew =
    capture !== undefined && capture.capturedAt > (setup.imported ?? 0);

  const apply = useCallback(
    (verb: string): void => {
      if (capture === undefined) {
        return;
      }
      const result = importGameCity(capture, setup);
      if (result === null) {
        return;
      }
      dispatchCancelling({
        city: city.id,
        setup: { ...result.setup, imported: capture.capturedAt },
        type: "import-game",
      });
      showNotice(importNotice(result, verb));
    },
    [capture, city.id, dispatchCancelling, setup, showNotice]
  );

  const shouldAutoFill = isNew && isEmpty(setup) && !run.running;
  useEffect(() => {
    if (shouldAutoFill) {
      apply("Filled");
    }
  }, [apply, shouldAutoFill]);

  const dismiss = useCallback((): void => {
    if (capture !== undefined) {
      dispatch({
        type: "update-city",
        update: markImported(capture.capturedAt),
      });
    }
  }, [capture, dispatch]);

  const importNow = useCallback((): void => {
    apply("Imported");
  }, [apply]);

  return {
    dismiss,
    importNow,
    pending: isNew && !shouldAutoFill ? capture : null,
  };
};
