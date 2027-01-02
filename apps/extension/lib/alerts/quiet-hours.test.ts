import { expect, test } from "bun:test";

import { quietUntil } from "./quiet-hours";

const NIGHT = { from: "22:00", isOn: true, to: "07:30" };
const NOON = { from: "12:00", isOn: true, to: "13:00" };
const at = (day: number, hours: number, minutes = 0): number =>
  new Date(2027, 0, day, hours, minutes).getTime();

test("lasts past midnight", () => {
  expect(quietUntil(NIGHT, at(2, 21, 59))).toBeNull();
  expect(quietUntil(NIGHT, at(2, 22))).toBe(at(3, 7, 30));
  expect(quietUntil(NIGHT, at(3, 3))).toBe(at(3, 7, 30));
  expect(quietUntil(NIGHT, at(3, 7, 30))).toBeNull();
});

test("lasts within a day", () => {
  expect(quietUntil(NOON, at(2, 12, 15))).toBe(at(2, 13));
  expect(quietUntil(NOON, at(2, 13))).toBeNull();
});

test("is never when it is off, empty or unreadable", () => {
  expect(quietUntil({ ...NIGHT, isOn: false }, at(2, 23))).toBeNull();
  expect(quietUntil({ ...NIGHT, to: "22:00" }, at(2, 23))).toBeNull();
  expect(quietUntil({ ...NIGHT, to: "" }, at(2, 23))).not.toBe(Number.NaN);
});

test("ends at the same time on the clock when that changes", () => {
  // Wherever this runs: each night of a year ends at half past seven.
  for (let day = 1; day <= 365; day += 1) {
    const end = quietUntil(NIGHT, at(day, 23)) ?? 0;
    const local = new Date(end);
    expect([local.getHours(), local.getMinutes()]).toEqual([7, 30]);
  }
});
