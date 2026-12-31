import { describe, expect, test } from "bun:test";

import type { CityEvent } from "@hoh-tools/gamedata/proto/city-events";

import { applyCityEvents } from "../src/game-snapshot.ts";
import type { StoredGameCities } from "../src/game-snapshot.ts";

const HOME = { id: "Home_1", key: "a", rot: 0, x: 1, y: 2 };
const FARM = { id: "Farm_1", key: "b", rot: 0, x: 5, y: 6 };

const load = (cityId: string, gameId: string): CityEvent => ({
  city: { buildings: [HOME, FARM], cityId, expansions: ["one"], gameId },
  kind: "city",
  timers: [],
});

const stored = applyCityEvents({}, "un1", [load("Capital", "7")], 100);

const buildingEvent = (building: typeof HOME, gameId = "7"): CityEvent => ({
  building,
  gameId,
  kind: "building",
  timers: [],
});

const after = (...events: CityEvent[]) =>
  applyCityEvents(stored, "un1", events, 200);

describe("applyCityEvents", () => {
  test("a loaded city replaces its own snapshot only", () => {
    const next = after(load("Arabia_Petra", "8"));
    expect(next.Capital).toBe(stored.Capital);
    expect(next.Arabia_Petra).toMatchObject({
      capturedAt: 200,
      gameId: "8",
      loadedAt: 200,
      server: "un1",
    });
  });

  test("changes, adds, moves and removes buildings", () => {
    const upgraded = { ...HOME, id: "Home_2" };
    const added = { ...HOME, key: "c", x: 9 };
    const next = after(
      buildingEvent(upgraded),
      buildingEvent(added),
      { kind: "moved", spots: [{ key: "c", rot: 1, x: 8, y: 8 }] },
      { key: "b", kind: "sold" }
    );
    expect(next.Capital?.buildings).toEqual([
      upgraded,
      { ...added, rot: 1, x: 8, y: 8 },
    ]);
    // Only a game load counts as loaded.
    expect(next.Capital).toMatchObject({ capturedAt: 200, loadedAt: 100 });
  });

  test("adds an expansion once it is unlocked", () => {
    const expansion = {
      gameId: "7",
      id: "two",
      kind: "expansion" as const,
      timers: [],
    };
    expect(after({ ...expansion, unlocked: false })).toBe(stored);
    expect(after({ ...expansion, unlocked: true }).Capital?.expansions).toEqual(
      ["one", "two"]
    );
  });

  test("returns the same object when nothing changed", () => {
    expect(
      after(
        buildingEvent(HOME),
        { kind: "moved", spots: [{ key: "a", rot: 0, x: 1, y: 2 }] },
        { key: "gone", kind: "sold" },
        { key: "", kind: "sold" }
      )
    ).toBe(stored);
  });

  test("ignores other cities and other servers", () => {
    const upgraded = { ...HOME, id: "Home_2" };
    expect(after(buildingEvent(upgraded, "8"))).toBe(stored);
    expect(applyCityEvents(stored, "un2", [buildingEvent(upgraded)], 200)).toBe(
      stored
    );
  });

  test("snapshots stored without ids wait for the next load", () => {
    const old: StoredGameCities = {
      Capital: {
        buildings: [{ id: "Home_1", rot: 0, x: 1, y: 2 }],
        capturedAt: 1,
        cityId: "Capital",
        expansions: [],
        server: "un1",
      },
    };
    expect(
      applyCityEvents(
        old,
        "un1",
        [buildingEvent(HOME), { key: "a", kind: "sold" }],
        200
      )
    ).toBe(old);
  });

  test("forgets a deleted city", () => {
    expect(after({ gameId: "7", kind: "deleted" })).toEqual({});
  });
});
