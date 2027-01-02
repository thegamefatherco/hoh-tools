import { describe, expect, test } from "bun:test";

import type {
  ResourceEvents,
  ResourceReading,
} from "@hoh-tools/gamedata/proto/resource-events";
import { limitedResourceById } from "@hoh-tools/gamedata/resources";
import type { LimitedResource } from "@hoh-tools/gamedata/resources";

import {
  amountAt,
  applyResourceEvents,
  EMPTY_RESOURCE_STATE,
  fullAt,
  limitOf,
  reachedAt,
} from "./resource-state";
import type { ResourceState } from "./resource-state";

const NOW = Date.parse("2027-01-02T12:00:00Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const resource = (id: string): LimitedResource => {
  const found = limitedResourceById(id);
  if (found === undefined) {
    throw new Error(`No resource ${id}`);
  }
  return found;
};
/** 5 tokens, one every 2 hours. */
const ARENA = resource("pvp_energy");
const COINS = resource("coins");
const RESEARCH = resource("research_points");

const read = (
  readings: ResourceReading[],
  state: ResourceState = EMPTY_RESOURCE_STATE,
  now = NOW,
  change: Partial<ResourceEvents> = {}
): ResourceState =>
  applyResourceEvents(
    state,
    { benefits: null, readings, wonders: {}, ...change },
    now
  );

const TWO_TOKENS = read([
  {
    amount: 2,
    extraLimit: 0,
    id: "pvp_energy",
    isFull: false,
    refillAt: NOW - 30 * MINUTE,
  },
]);

describe("refills", () => {
  test("come in whole periods from the last one, up to the limit", () => {
    expect(amountAt(TWO_TOKENS, ARENA, NOW)).toBe(2);
    expect(amountAt(TWO_TOKENS, ARENA, NOW + 90 * MINUTE - 1)).toBe(2);
    expect(amountAt(TWO_TOKENS, ARENA, NOW + 90 * MINUTE)).toBe(3);
    expect(amountAt(TWO_TOKENS, ARENA, NOW + 100 * HOUR)).toBe(5);
  });

  test("say when there will be how many", () => {
    expect(reachedAt(TWO_TOKENS, ARENA, 3)).toBe(NOW + 90 * MINUTE);
    expect(fullAt(TWO_TOKENS, ARENA)).toBe(NOW + 5.5 * HOUR);
    expect(reachedAt(TWO_TOKENS, ARENA, 2)).toBe(NOW);
    expect(reachedAt(TWO_TOKENS, ARENA, 6)).toBeNull();
  });

  test("keep their rhythm when the player spends one", () => {
    const later = NOW + 2 * HOUR;
    const spent = read([{ amount: 2, id: "pvp_energy" }], TWO_TOKENS, later);
    expect(amountAt(spent, ARENA, later)).toBe(2);
    expect(reachedAt(spent, ARENA, 3)).toBe(NOW + 3.5 * HOUR);
    expect(spent.resources.pvp_energy?.changedAt).toBe(later);
  });

  test("don't count as a change when they are what was expected", () => {
    const later = NOW + 2 * HOUR;
    const same = read([{ amount: 3, id: "pvp_energy" }], TWO_TOKENS, later);
    expect(same.resources.pvp_energy?.changedAt).toBe(NOW);
  });

  test("are guessed until the game sends a timer", () => {
    const guess = read([{ amount: 4, id: "pvp_energy" }]);
    expect(guess.resources.pvp_energy?.isGuess).toBe(true);
    expect(fullAt(guess, ARENA)).toBe(NOW + 2 * HOUR);
    const known = read(
      [{ amount: 4, id: "pvp_energy", refillAt: NOW - HOUR }],
      guess
    );
    expect(known.resources.pvp_energy?.isGuess).toBeUndefined();
    expect(fullAt(known, ARENA)).toBe(NOW + HOUR);
  });

  test("stop above the limit", () => {
    const bought = read([
      { amount: 12, id: "pvp_energy", isFull: true, refillAt: NOW },
    ]);
    expect(amountAt(bought, ARENA, NOW + 10 * HOUR)).toBe(12);
  });
});

describe("limits", () => {
  test("grow with rewards and subscriptions", () => {
    const state = read([{ amount: 7, extraLimit: 75_000, id: "coins" }]);
    expect(limitOf(state, COINS)).toBe(100_000);
    const subscribed = read([], state, NOW, { benefits: ["STORAGE_CAPACITY"] });
    expect(limitOf(subscribed, COINS)).toBe(200_000);
  });

  test("and refills change with a wonder's level", () => {
    const points = read(
      [{ amount: 24, id: "research_points", refillAt: NOW }],
      EMPTY_RESOURCE_STATE,
      NOW,
      { wonders: { Capital_TowerOfPisa: 1 } }
    );
    expect(limitOf(points, RESEARCH)).toBe(25);
    expect(fullAt(points, RESEARCH)).toBe(NOW + 0.9 * HOUR);
    const inactive = read([], points, NOW, {
      wonders: { Capital_TowerOfPisa: 0 },
    });
    expect(limitOf(inactive, RESEARCH)).toBe(10);
  });

  test("are where the game says it is full", () => {
    const state = read(
      [{ amount: 20, id: "research_points", isFull: true }],
      EMPTY_RESOURCE_STATE,
      NOW,
      { wonders: { Capital_TowerOfPisa: 30 } }
    );
    expect(limitOf(state, RESEARCH)).toBe(20);
  });
});

test("keeps the same state when a call says nothing about limited resources", () => {
  expect(read([{ amount: 1, id: "wine" }], TWO_TOKENS)).toBe(TWO_TOKENS);
});

test("nobody knows when coins reach their limit", () => {
  const state = read([{ amount: 7, id: "coins" }]);
  expect(fullAt(state, COINS)).toBeNull();
});
