import { expect, test } from "bun:test";

import { queueValues, timerName } from "./alert-text";
import type { DueGroup, QueueTimer } from "./queue-timers";
import { alertContent, DEFAULT_ALERT_SETTINGS } from "./settings";

const NOW = 1_000_000;
const MINUTE = 60_000;

const TAILOR = {
  buildingId: "RomanEmpire_Workshop_Tailor_1",
  products: ["Production10_Building_RomanEmpire_Workshop_Tailor_1"],
};
const HOME = { buildingId: "ByzantineEra_Home_Small_1", products: ["x"] };
const FARM = { buildingId: "RomanEmpire_Farm_Domestic_3" };
const HALL = { buildingId: "ByzantineEra_City_CityHall_1" };

const timers = (count: number, building: Partial<QueueTimer>): QueueTimer[] =>
  Array.from({ length: count }, (_value, index) => ({
    endsAt: NOW,
    gameId: "7",
    id: String(index),
    kind: "production",
    ...building,
  }));
const group = (items: QueueTimer[], cityId?: string): DueGroup => ({
  cityId,
  gameId: "7",
  items,
  kind: items[0]?.kind ?? "production",
});

/** The notification as the player gets it who changed no text. */
const textOf = (
  due: DueGroup,
  server: string,
  now: number
): { message: string; title: string } => {
  const { message, title } = alertContent(
    DEFAULT_ALERT_SETTINGS,
    due.kind,
    queueValues(due, server, now)
  );
  return { message, title };
};

test("names a building, and its goods when it has a choice", () => {
  expect(timerName(TAILOR)).toBe("Tailor (Cape)");
  expect(timerName(HOME)).toBe("Small Home");
  expect(timerName({})).toBeNull();
  expect(timerName({ buildingId: "FromANewerGame_1" })).toBeNull();
});

test("tells what is ready, the city and the world", () => {
  const items = [...timers(1, HOME), ...timers(3, TAILOR)];
  expect(textOf(group(items, "Capital"), "un1", NOW)).toEqual({
    message: "3× Tailor (Cape), Small Home\nCapital · un1",
    title: "4 productions ready",
  });
});

test("keeps the names short", () => {
  const items = [
    ...timers(4, TAILOR),
    ...timers(3, HOME),
    ...timers(2, FARM),
    ...timers(1, HALL),
    // Stored before the extension read names.
    ...timers(1, {}),
  ];
  expect(textOf(group(items, "Capital"), "un1", NOW).message).toStartWith(
    "4× Tailor (Cape), 3× Small Home, 2× Domestic Farm and 2 more\n"
  );
});

test("expansions and old timers have no names", () => {
  const items = timers(1, { kind: "expansion" });
  expect(textOf(group(items, "Arabia_Petra"), "un1", NOW)).toEqual({
    message: "Arabia · Petra · un1",
    title: "1 expansion ready",
  });
  expect(textOf(group(timers(2, {})), "un1", NOW).message).toBe(
    "Your city · un1"
  );
});

test("an early warning says when", () => {
  const items = timers(2, { ...HOME, endsAt: NOW + 5 * MINUTE });
  expect(textOf(group(items), "un1", NOW).title).toBe(
    "2 productions ready in 5 min"
  );
});
