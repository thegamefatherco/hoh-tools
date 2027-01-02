import { expect, test } from "bun:test";

import { DEFAULT_ALERT_SETTINGS } from "./settings";
import type { Alert } from "./show-alert";
import {
  EMPTY_ALERT_QUEUE,
  sortOut,
  takeWaiting,
  withSnoozed,
} from "./waiting-alerts";

const NIGHT = new Date(2027, 0, 2, 23).getTime();
const MORNING = new Date(2027, 0, 3, 7).getTime();
const NOON = new Date(2027, 0, 3, 12).getTime();
const MINUTE = 60_000;
const QUIET = {
  ...DEFAULT_ALERT_SETTINGS,
  quietHours: { ...DEFAULT_ALERT_SETTINGS.quietHours, isOn: true },
};
const alert = (id: string, title = id): Alert => ({
  id: `resource|un1|${id}`,
  message: "",
  title,
});

test("shows alerts right away outside of the quiet hours", () => {
  const { queue, shown } = sortOut(
    EMPTY_ALERT_QUEUE,
    [alert("a")],
    QUIET,
    NOON
  );
  expect(shown).toEqual([alert("a")]);
  expect(queue.waiting).toEqual([]);
});

test("drops alerts while paused", () => {
  const paused = { ...QUIET, isPaused: true };
  expect(sortOut(EMPTY_ALERT_QUEUE, [alert("a")], paused, NIGHT)).toEqual({
    queue: EMPTY_ALERT_QUEUE,
    shown: [],
  });
});

test("sums up what the quiet hours held back, the newest of each", () => {
  const first = sortOut(
    EMPTY_ALERT_QUEUE,
    [alert("a", "old"), alert("b")],
    QUIET,
    NIGHT
  );
  const second = sortOut(first.queue, [alert("a", "new")], QUIET, NIGHT);
  expect(second.shown).toEqual([]);

  const early = takeWaiting(second.queue, QUIET, NIGHT + MINUTE);
  expect(early).toEqual({ nextAt: MORNING, queue: second.queue, shown: [] });

  const { nextAt, queue, shown } = takeWaiting(second.queue, QUIET, MORNING);
  expect(shown).toEqual([
    {
      id: "summary|un1",
      message: "b\nnew",
      title: "2 alerts while it was quiet",
    },
  ]);
  expect(nextAt).toBeNull();
  expect(queue.waiting).toEqual([]);
});

test("a single held alert comes as it is, also when quiet hours are turned off", () => {
  const { queue } = sortOut(EMPTY_ALERT_QUEUE, [alert("a")], QUIET, NIGHT);
  expect(takeWaiting(queue, DEFAULT_ALERT_SETTINGS, NIGHT).shown).toEqual([
    alert("a"),
  ]);
});

test("a snoozed alert comes back", () => {
  const { queue } = sortOut(EMPTY_ALERT_QUEUE, [alert("a")], QUIET, NOON);
  const until = NOON + 15 * MINUTE;
  const snoozed = withSnoozed(queue, alert("a").id, until);
  expect(takeWaiting(snoozed, QUIET, NOON)).toMatchObject({
    nextAt: until,
    shown: [],
  });
  expect(takeWaiting(snoozed, QUIET, until).shown).toEqual([alert("a")]);
  expect(withSnoozed(queue, "unknown", until)).toBe(queue);
});

test("a snooze that ends in the quiet hours lasts until they end", () => {
  const { queue } = sortOut(EMPTY_ALERT_QUEUE, [alert("a")], QUIET, NOON);
  const snoozed = withSnoozed(queue, alert("a").id, NIGHT);
  const night = takeWaiting(snoozed, QUIET, NIGHT);
  expect(night).toMatchObject({ nextAt: MORNING, shown: [] });
  expect(takeWaiting(night.queue, QUIET, MORNING).shown).toEqual([alert("a")]);
});
