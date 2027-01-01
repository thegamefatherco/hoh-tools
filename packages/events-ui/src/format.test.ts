import { describe, expect, test } from "bun:test";

import { formatDuration, formatTicking } from "./duration.ts";
import { formatCountdown, formatDay, timeAgo } from "./format.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("formatDuration", () => {
  test("shows the two largest units", () => {
    expect(
      [
        1000,
        5 * MINUTE,
        2 * HOUR,
        2 * HOUR + 10 * MINUTE,
        7 * DAY,
        3 * DAY + 4 * HOUR + 5 * MINUTE,
      ].map(formatDuration)
    ).toEqual(["1 min", "5 min", "2 h", "2 h 10 min", "7 d", "3 d 4 h"]);
  });
});

describe("formatCountdown", () => {
  test("counts to the start, then to the end, then from it", () => {
    const span = { endsAt: 2 * DAY, startsAt: DAY };
    expect([0, DAY, 3 * DAY].map((now) => formatCountdown(span, now))).toEqual([
      "Starts in 1 d",
      "Ends in 1 d",
      "Ended 1 d ago",
    ]);
  });
});

describe("timeAgo", () => {
  test("rounds down to the largest unit", () => {
    expect(
      [0, 5 * MINUTE, 2 * HOUR, DAY].map((ago) => timeAgo(0, ago))
    ).toEqual(["just now", "5 minutes ago", "2 hours ago", "1 day ago"]);
  });
});

describe("formatDay", () => {
  test("names the year only when it is not this one", () => {
    const now = Date.UTC(2026, 11, 20);
    expect(formatDay(Date.UTC(2026, 4, 1, 12), now)).toBe("May 1");
    expect(formatDay(Date.UTC(2027, 4, 1, 12), now)).toBe("May 1, 2027");
  });
});

test("a ticking countdown counts its last minute in seconds", () => {
  expect([2 * MINUTE, 45_000, 1, -5000].map(formatTicking)).toEqual([
    "2 min",
    "45 s",
    "1 s",
    "0 s",
  ]);
});
