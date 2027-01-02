import { expect, test } from "bun:test";

import type { BattleSummary } from "@hoh-tools/battle-log/record";

import { filterBattles, NO_FILTERS } from "./filters.ts";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;
const battle = (change: Partial<BattleSummary>): BattleSummary => ({
  at: NOW - DAY / 2,
  detail: "recap",
  enemyHeroes: ["Odysseus"],
  id: "1",
  location: { type: "" },
  mode: "arena",
  opponent: { id: "9", name: "Eve" },
  ownHeroes: ["Hatshepsut"],
  result: "won",
  server: "un1",
  side: "attack",
  stars: 0,
  ...change,
});
const BATTLES = [
  battle({}),
  battle({ at: NOW - 3 * DAY, id: "2", mode: "campaign", result: "lost" }),
  battle({ detail: "replay", id: "3", mode: "atlantis", server: "un2" }),
];
const ids = (filters: Partial<typeof NO_FILTERS>): string[] =>
  filterBattles(BATTLES, { ...NO_FILTERS, ...filters }, NOW).map(
    ({ id }) => id
  );

test("lets everything through without filters", () => {
  expect(ids({})).toEqual(["1", "2", "3"]);
});

test("filters by what a battle was", () => {
  expect(ids({ mode: "campaign" })).toEqual(["2"]);
  expect(ids({ result: "won" })).toEqual(["1", "3"]);
  expect(ids({ detail: "replay" })).toEqual(["3"]);
  expect(ids({ server: "un2" })).toEqual(["3"]);
  expect(ids({ days: 1 })).toEqual(["1", "3"]);
});

test("finds players, heroes and modes by every word", () => {
  expect(ids({ search: "eve hatshepsut" })).toEqual(["1", "2", "3"]);
  expect(ids({ search: "odysseus arena" })).toEqual(["1"]);
  expect(ids({ search: "nobody" })).toEqual([]);
});
