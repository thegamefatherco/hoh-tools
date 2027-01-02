import { expect, test } from "bun:test";

import { pruneBattles } from "./prune";
import type { StoredSummary } from "./prune";

const battle = (at: number, size: number, isPinned = false): StoredSummary => ({
  at,
  detail: "recap",
  enemyHeroes: [],
  id: String(at),
  isPinned,
  location: { type: "" },
  mode: "other",
  ownHeroes: [],
  result: "won",
  server: "un1",
  side: "attack",
  size,
  stars: 0,
});
const idsOf = (battles: StoredSummary[]): string[] =>
  battles.map(({ id }) => id);

test("keeps everything within the limits", () => {
  const stored = [battle(1, 10), battle(2, 10)];
  expect(pruneBattles(stored, 20, 2)).toEqual({ emptied: [], removed: [] });
});

test("takes the details of the oldest, but not of pinned ones", () => {
  const stored = [battle(3, 10), battle(1, 10, true), battle(2, 10)];
  const { emptied, removed } = pruneBattles(stored, 20, 10);
  expect(idsOf(emptied)).toEqual(["2"]);
  expect(removed).toEqual([]);
});

test("removes the oldest when there are too many", () => {
  const stored = [battle(1, 10), battle(2, 10), battle(3, 10), battle(4, 10)];
  const { emptied, removed } = pruneBattles(stored, 15, 3);
  expect(idsOf(removed)).toEqual(["1"]);
  expect(idsOf(emptied)).toEqual(["2", "3"]);
});
