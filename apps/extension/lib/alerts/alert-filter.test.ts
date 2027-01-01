import { expect, test } from "bun:test";

import { wantedGroups } from "./alert-filter";
import type { DueGroup, QueueTimer } from "./queue-timers";
import { DEFAULT_ALERT_SETTINGS } from "./settings";
import type { AlertSettings } from "./settings";

const timer = (id: string, buildingId?: string): QueueTimer => ({
  buildingId,
  endsAt: 1,
  gameId: "7",
  id,
  kind: "production",
});
const GROUP: DueGroup = {
  cityId: "Arabia_Petra",
  gameId: "7",
  items: [
    timer("home", "ByzantineEra_Home_Small_1"),
    timer("tailor", "RomanEmpire_Workshop_Tailor_1"),
    timer("old"),
  ],
  kind: "production",
};
const settings = (change: Partial<AlertSettings> = {}): AlertSettings => ({
  ...DEFAULT_ALERT_SETTINGS,
  ...change,
  rules: {
    ...DEFAULT_ALERT_SETTINGS.rules,
    production: { isOn: true },
    ...change.rules,
  },
});
const idsOf = (groups: DueGroup[]): string[] =>
  groups.flatMap(({ items }) => items.map(({ id }) => id));
const mutedTypes = (types: string[]) =>
  settings({
    rules: {
      ...DEFAULT_ALERT_SETTINGS.rules,
      production: { isOn: true, mutedTypes: types },
    },
  });

test("nothing while paused or off", () => {
  expect(wantedGroups([GROUP], settings({ isPaused: true }))).toEqual([]);
  expect(wantedGroups([GROUP], DEFAULT_ALERT_SETTINGS)).toEqual([]);
  expect(wantedGroups([GROUP], settings())).toEqual([GROUP]);
});

test("leaves out muted types, but not what has no known type", () => {
  expect(idsOf(wantedGroups([GROUP], mutedTypes(["home"])))).toEqual([
    "tailor",
    "old",
  ]);
  const homes = { ...GROUP, items: GROUP.items.slice(0, 1) };
  expect(wantedGroups([homes], mutedTypes(["home"]))).toEqual([]);
});

test("leaves out every city of a muted culture", () => {
  const muted = settings({ mutedCultures: ["Arabia"] });
  const unknown = { ...GROUP, cityId: undefined };
  expect(wantedGroups([GROUP, unknown], muted)).toEqual([unknown]);
});
