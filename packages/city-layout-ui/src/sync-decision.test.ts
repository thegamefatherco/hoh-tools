import { describe, expect, test } from "bun:test";

import type { CapturedGameCity } from "@hoh-tools/city-layout/game-import";
import { emptyCitySetup } from "@hoh-tools/city-layout/setup";
import type { CitySetup } from "@hoh-tools/city-layout/setup";

import { markImported, markSynced } from "./state";
import { decideSync } from "./sync-decision";

const HOME = "Mayas_Home_Priest_6";

const captureAt = (
  x: number,
  capturedAt: number,
  loadedAt?: number
): CapturedGameCity => ({
  buildings: [{ id: HOME, rot: 0, x, y: 35 }],
  capturedAt,
  cityId: "Mayas_ChichenItza",
  expansions: ["Mayas_ChichenItza_6"],
  loadedAt,
});

/** The city as synced from the capture. */
const syncedWith = (capture: CapturedGameCity): CitySetup => {
  const decision = decideSync(emptyCitySetup(), capture, false);
  if (decision.kind !== "update") {
    throw new Error("An empty city did not fill itself");
  }
  return markSynced(capture.capturedAt)(decision.result.setup);
};

const synced = syncedWith(captureAt(31, 100, 100));
const optimized: CitySetup = {
  ...synced,
  result: synced.result && { ...synced.result, px: [35] },
};

const kindOf = (
  setup: CitySetup,
  capture?: CapturedGameCity,
  isBusy = false
): string => decideSync(setup, capture, isBusy).kind;

describe("decideSync", () => {
  test("does nothing without a newer capture", () => {
    expect(kindOf(synced)).toBe("none");
    expect(kindOf(synced, captureAt(40, 100, 100))).toBe("none");
  });

  test("a city without changes follows the game, also between loads", () => {
    expect(kindOf(synced, captureAt(40, 200, 200))).toBe("update");
    expect(kindOf(synced, captureAt(40, 200, 100))).toBe("update");
  });

  test("changed cities stay; only a game load brings an offer", () => {
    expect(kindOf(optimized, captureAt(40, 200, 200))).toBe("offer");
    expect(kindOf(optimized, captureAt(40, 200, 100))).toBe("none");
    // Snapshots stored by older versions have no load time.
    expect(kindOf(optimized, captureAt(40, 200))).toBe("offer");
  });

  test("a dismissed offer stays away until the next load", () => {
    const dismissed = markImported(200)(optimized);
    expect(kindOf(dismissed, captureAt(41, 300, 200))).toBe("none");
    expect(kindOf(dismissed, captureAt(41, 300, 300))).toBe("offer");
  });

  test("syncing resumes once the game matches the player's layout", () => {
    const rebuilt = captureAt(35, 300, 100);
    expect(kindOf(optimized, rebuilt)).toBe("mark");
    const resumed = markSynced(300)(optimized);
    expect(kindOf(resumed, captureAt(36, 400, 100))).toBe("update");
  });

  test("waits while a search or edit mode uses the city", () => {
    expect(kindOf(synced, captureAt(40, 200, 200), true)).toBe("none");
    expect(kindOf(emptyCitySetup(), captureAt(40, 200), true)).toBe("none");
    expect(kindOf(optimized, captureAt(40, 200, 200), true)).toBe("offer");
  });

  test("a setup from before syncing is never replaced", () => {
    const legacy = { ...optimized, imported: undefined, synced: undefined };
    expect(kindOf(legacy, captureAt(40, 200, 200))).toBe("offer");
  });
});
