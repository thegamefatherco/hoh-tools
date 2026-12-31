import { describe, expect, test } from "bun:test";

import type {
  CityEvent,
  CityTimer,
} from "@hoh-tools/gamedata/proto/city-events";

import {
  applyQueueEvents,
  EMPTY_QUEUE_STATE,
  nextCheckAt,
  takeDue,
} from "./queue-timers";
import type { QueueState } from "./queue-timers";

const NOW = 1_000_000;
const SECOND = 1000;
const MINUTE = 60 * SECOND;

const production = (key: string, endsAt: number): CityTimer => ({
  buildingKey: key,
  endsAt,
  id: `production:${key}:1`,
  kind: "production",
});
const upgrade = (key: string, endsAt: number): CityTimer => ({
  buildingKey: key,
  endsAt,
  id: `building:${key}`,
  kind: "building",
});

const load = (timers: CityTimer[], gameId = "7"): CityEvent => ({
  city: { buildings: [], cityId: `City${gameId}`, expansions: [], gameId },
  kind: "city",
  timers,
});
const building = (key: string, timers: CityTimer[]): CityEvent => ({
  building: { id: "Home_1", key, rot: 0, x: 0, y: 0 },
  gameId: "7",
  kind: "building",
  timers,
});

const after = (
  events: CityEvent[],
  state: QueueState = EMPTY_QUEUE_STATE,
  now = NOW
): QueueState => applyQueueEvents(state, events, now);
const idsOf = ({ timers }: QueueState): string[] => timers.map(({ id }) => id);

describe("applyQueueEvents", () => {
  test("a loaded city replaces its own timers, without the ended ones", () => {
    const first = after([
      load([upgrade("a", NOW + MINUTE)]),
      load([upgrade("b", NOW + MINUTE)], "8"),
    ]);
    const next = after(
      [load([upgrade("c", NOW + MINUTE), upgrade("d", NOW - 1)])],
      first
    );
    expect(idsOf(next)).toEqual(["building:b", "building:c"]);
    expect(next.cities).toEqual({ 7: "City7", 8: "City8" });
  });

  test("a reload keeps a tracked completion pending during the settling delay", () => {
    const end = NOW + MINUTE;
    const state = after([
      load([upgrade("a", end), upgrade("b", end + MINUTE)]),
    ]);
    const reloaded = after([load([])], state, end + SECOND);
    expect(idsOf(reloaded)).toEqual(["building:a"]);
    expect(takeDue(reloaded, end + 5 * SECOND).due).toEqual([
      { cityId: "City7", count: 1, gameId: "7", kind: "building" },
    ]);
  });

  test("a reload drops a completion whose queue runs again", () => {
    const end = NOW + MINUTE;
    const state = after([load([production("a", end)])]);
    const restarted = production("a", end + 20 * SECOND);
    const reloaded = after([load([restarted])], state, end + 2 * SECOND);
    expect(reloaded.timers).toEqual([{ ...restarted, gameId: "7" }]);
  });

  test("collecting or extending right after the end cancels the alert", () => {
    const end = NOW + MINUTE;
    const state = after([building("a", [production("a", end)])]);
    const collected = after([building("a", [])], state, end + 2 * SECOND);
    expect(collected.timers).toEqual([]);
    const extended = after(
      [building("a", [production("a", end + MINUTE)])],
      state,
      end + 2 * SECOND
    );
    expect(takeDue(extended, end + 5 * SECOND).due).toEqual([]);
    expect(nextCheckAt(extended)).toBe(end + MINUTE + 5 * SECOND);
  });

  test("a building replaces its own timers only", () => {
    const state = after([
      load([
        upgrade("a", NOW + MINUTE),
        production("a", NOW + MINUTE),
        upgrade("b", NOW + MINUTE),
      ]),
    ]);
    const next = after(
      [building("a", [production("a", NOW + 2 * MINUTE)])],
      state
    );
    expect(idsOf(next)).toEqual(["building:b", "production:a:1"]);
  });

  test("queueing more moves a building's end", () => {
    const end = NOW + MINUTE;
    const state = after([building("a", [production("a", end)])]);
    const longer = after(
      [building("a", [production("a", end + MINUTE)])],
      state
    );
    expect(takeDue(longer, end + 10 * SECOND).due).toEqual([]);
    expect(nextCheckAt(longer)).toBe(end + MINUTE + 5 * SECOND);
  });

  test("selling, unlocking and deleting remove timers", () => {
    const expansion: CityTimer = {
      endsAt: NOW + MINUTE,
      id: "expansion:Capital_2",
      kind: "expansion",
    };
    const state = after([load([upgrade("a", NOW + MINUTE), expansion])]);
    expect(idsOf(after([{ key: "a", kind: "sold" }], state))).toEqual([
      expansion.id,
    ]);
    const unlocked: CityEvent = {
      gameId: "7",
      id: "Capital_2",
      kind: "expansion",
      timers: [],
      unlocked: true,
    };
    expect(idsOf(after([unlocked], state))).toEqual(["building:a"]);
    expect(after([{ gameId: "7", kind: "deleted" }], state)).toEqual(
      EMPTY_QUEUE_STATE
    );
  });
});

describe("takeDue", () => {
  const END = NOW + MINUTE;

  test("a batch makes one group per city and kind", () => {
    const farms = Array.from({ length: 20 }, (_value, index) =>
      production(`farm${index}`, END + index * SECOND)
    );
    const state = after([
      load([...farms, upgrade("a", END), production("late", END + MINUTE)]),
      load([production("b", END)], "8"),
    ]);
    const { due, state: left } = takeDue(state, nextCheckAt(state) ?? 0);
    expect(due).toEqual([
      { cityId: "City7", count: 20, gameId: "7", kind: "production" },
      { cityId: "City7", count: 1, gameId: "7", kind: "building" },
      { cityId: "City8", count: 1, gameId: "8", kind: "production" },
    ]);
    expect(idsOf(left)).toEqual(["production:late:1"]);
  });

  test("an early batch requires a settled timer of the same city and kind", () => {
    const later = END + 35 * SECOND;
    const state = after([
      load([production("a", END), production("b", later), upgrade("c", later)]),
      load([production("d", later)], "8"),
    ]);
    const first = takeDue(state, END + 5 * SECOND);
    expect(first.due).toEqual([
      { cityId: "City7", count: 2, gameId: "7", kind: "production" },
    ]);
    expect(idsOf(first.state)).toEqual(["building:c", "production:d:1"]);
    expect(takeDue(first.state, later + 5 * SECOND).due).toEqual([
      { cityId: "City7", count: 1, gameId: "7", kind: "building" },
      { cityId: "City8", count: 1, gameId: "8", kind: "production" },
    ]);
  });

  test("waking up early doesn't split a batch", () => {
    const state = after([load([production("a", END)])]);
    expect(takeDue(state, END - SECOND)).toEqual({ due: [], state });
    expect(takeDue(state, END)).toEqual({ due: [], state });
  });

  test("a game load doesn't bring back what was reported early", () => {
    const city = load([
      production("a", END),
      production("b", END + 20 * SECOND),
    ]);
    const { due, state } = takeDue(after([city]), END + 5 * SECOND);
    expect(due[0]?.count).toBe(2);
    expect(idsOf(after([city], state, END + 6 * SECOND))).toEqual([]);
    // The marks don't pile up.
    expect(after([], state, END + MINUTE).reported).toEqual({});
  });

  test("timers that ended while the browser was closed come together", () => {
    const state = after([
      load([production("a", END), production("b", END + 10 * MINUTE)]),
    ]);
    const { due, state: left } = takeDue(state, END + 60 * MINUTE);
    expect(due.map(({ count }) => count)).toEqual([2]);
    expect(nextCheckAt(left)).toBeNull();
  });
});
