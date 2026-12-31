import { importGameCity } from "@hoh-tools/city-layout/game-import";
import type {
  CapturedGameCity,
  GameImport,
} from "@hoh-tools/city-layout/game-import";
import {
  hasPendingChanges,
  setupFingerprint,
} from "@hoh-tools/city-layout/setup";
import type { CitySetup } from "@hoh-tools/city-layout/setup";

export type SyncDecision =
  /** Nothing new, or not now: a search or edit mode is using the city. */
  | { kind: "none" }
  /** The game has what the setup has; only the marker is behind. */
  | { kind: "mark" }
  /** The player changed nothing: the city follows the game. */
  | { kind: "update"; result: GameImport }
  /** The player's changes stay; the game's city is offered instead. */
  | { kind: "offer" };

const NONE: SyncDecision = { kind: "none" };

/** What to do with the city the extension last read from the game. */
export const decideSync = (
  setup: CitySetup,
  capture: CapturedGameCity | undefined,
  isBusy: boolean
): SyncDecision => {
  const imported = setup.imported ?? 0;
  if (capture === undefined || capture.capturedAt <= imported) {
    return NONE;
  }
  // Changes made while playing don't bring a dismissed offer back; a game load does.
  const isOffered = (capture.loadedAt ?? capture.capturedAt) > imported;
  const isPending = hasPendingChanges(setup);
  if (isBusy) {
    return isPending && isOffered ? { kind: "offer" } : NONE;
  }
  const result = importGameCity(capture, setup);
  if (result === null) {
    return NONE;
  }
  if (setupFingerprint(result.setup) === setupFingerprint(setup)) {
    return { kind: "mark" };
  }
  if (!isPending) {
    return { kind: "update", result };
  }
  return isOffered ? { kind: "offer" } : NONE;
};
