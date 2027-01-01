import { expect, test } from "bun:test";

import { cityProgress, percentOf } from "./queue-progress";
import type { QueueTimer } from "./queue-timers";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const TAILOR = {
  buildingId: "RomanEmpire_Workshop_Tailor_1",
  products: ["Production10_Building_RomanEmpire_Workshop_Tailor_1"],
};
const WOOL = {
  ...TAILOR,
  products: ["Production1_Building_RomanEmpire_Workshop_Tailor_1"],
};

const timer = (id: string, change: Partial<QueueTimer> = {}): QueueTimer => ({
  endsAt: 100 * MINUTE,
  gameId: "7",
  id,
  kind: "production",
  startsAt: 0,
  ...change,
});
const rowsOf = (timers: QueueTimer[]) =>
  cityProgress({ un1: { cities: { 7: "Capital" }, reported: {}, timers } })
    .flatMap(({ sections }) => sections)
    .flatMap(({ rows }) => rows);

test("alike productions that end together share a row", () => {
  const rows = rowsOf([
    timer("a", { ...TAILOR, startsAt: 5 * SECOND }),
    timer("b", { ...TAILOR, endsAt: 100 * MINUTE + 20 * SECOND }),
    timer("later", { ...TAILOR, endsAt: 130 * MINUTE }),
    timer("wool", WOOL),
  ]);
  expect(rows.map(({ count, name }) => `${count} ${name}`)).toEqual([
    "2 Tailor (Cape)",
    "1 Tailor (Wool)",
    "1 Tailor (Cape)",
  ]);
  expect(rows[0]).toMatchObject({
    endsAt: 100 * MINUTE + 20 * SECOND,
    startsAt: 0,
  });
});

test("one entry per city, with its kinds in the order of the alerts", () => {
  const cities = cityProgress({
    un1: {
      cities: { 7: "Capital" },
      reported: {},
      timers: [
        timer("p"),
        timer("e", { kind: "expansion" }),
        timer("other", { gameId: "8" }),
      ],
    },
  });
  expect(cities.map(({ name }) => name)).toEqual(["Capital", "Your city"]);
  expect(cities[0]?.sections.map(({ kind }) => kind)).toEqual([
    "expansion",
    "production",
  ]);
});

test("how far it is, unless the start is unknown", () => {
  const span = { endsAt: 100, startsAt: 0 };
  expect([-5, 25, 200].map((now) => percentOf(span, now))).toEqual([
    0, 25, 100,
  ]);
  expect(percentOf({ endsAt: 100, startsAt: null }, 50)).toBeNull();
  const [row] = rowsOf([timer("old", { startsAt: undefined })]);
  expect(row?.startsAt).toBeNull();
});
