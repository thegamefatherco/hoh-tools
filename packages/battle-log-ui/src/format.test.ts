import { expect, test } from "bun:test";

import {
  formatAmount,
  formatClock,
  formatSeconds,
  formatShare,
} from "./format.ts";

test("writes amounts, shares and times", () => {
  expect([0, 950.4, 9870, 157_443].map(formatAmount)).toEqual([
    "0",
    "950",
    "9,870",
    "157.4K",
  ]);
  expect(formatShare(0.686)).toBe("69%");
  expect([0, 7340, 59_999, 65_000].map(formatClock)).toEqual([
    "0:00.0",
    "0:07.3",
    "0:59.9",
    "1:05.0",
  ]);
  expect([17.43, 65].map(formatSeconds)).toEqual(["17.4 s", "1 min 5 s"]);
});
