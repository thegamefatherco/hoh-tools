import { describe, expect, test } from "bun:test";

import type { GameEvent } from "@hoh-tools/gamedata/proto/game-events";

import {
  checkReminders,
  reminderAlert,
  withoutPast,
  withReminder,
} from "./reminder-schedule";
import type { EventReminder, ReminderPoint } from "./reminder-schedule";
import { alertContent, DEFAULT_ALERT_SETTINGS } from "./settings";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const START = 10 * DAY;
const END = START + 3 * DAY;

const event = (id: string, change: Partial<GameEvent> = {}): GameEvent => ({
  components: [],
  definitionId: "EliteArena1",
  endsAt: END,
  id,
  startsAt: START,
  state: "prepared",
  ...change,
});
const reminder = (change: Partial<EventReminder> = {}): EventReminder => ({
  atStart: true,
  beforeEndMinutes: 60,
  createdAt: 0,
  eventId: "1",
  repeats: false,
  server: "un1",
  title: "Elite Arena",
  ...change,
});
const check = (
  reminders: EventReminder[],
  events: GameEvent[],
  now: number,
  sent = {}
) => checkReminders(reminders, { un1: { events } }, sent, now);
const pointsOf = ({ due }: ReturnType<typeof check>): string[] =>
  due.map(({ event: { id }, point }) => `${id} ${point}`);

describe("checkReminders", () => {
  test("the start, then the end, once each", () => {
    const before = check([reminder()], [event("1")], START - DAY);
    expect(before).toEqual({ due: [], nextAt: START, sent: {} });
    const start = check([reminder()], [event("1")], START);
    expect(pointsOf(start)).toEqual(["1 start"]);
    expect(start.nextAt).toBe(END - HOUR);
    const end = check([reminder()], [event("1")], END - HOUR, start.sent);
    expect(pointsOf(end)).toEqual(["1 end"]);
    expect(end.nextAt).toBeNull();
    expect(
      pointsOf(check([reminder()], [event("1")], END - MINUTE, end.sent))
    ).toEqual([]);
  });

  test("late ones come while the event runs, not after", () => {
    const list = [event("1")];
    expect(pointsOf(check([reminder()], list, START + DAY))).toEqual([
      "1 start",
    ]);
    expect(pointsOf(check([reminder()], list, END))).toEqual([]);
  });

  test("a reminder set during the event isn't about its start", () => {
    const late = reminder({ createdAt: START + HOUR });
    expect(pointsOf(check([late], [event("1")], START + 2 * HOUR))).toEqual([]);
  });

  test("moved dates count anew", () => {
    const { sent } = check([reminder()], [event("1")], END - HOUR);
    const moved = event("1", { endsAt: END + DAY });
    const next = check([reminder()], [moved], END - HOUR, sent);
    expect(pointsOf(next)).toEqual([]);
    expect(next.nextAt).toBe(END + DAY - HOUR);
  });

  test("repeats for events of the same name on the same server", () => {
    const repeated = reminder({ beforeEndMinutes: null, repeats: true });
    const events = [
      event("2", { definitionId: "EliteArena4" }),
      event("3", { definitionId: "PvP" }),
    ];
    expect(pointsOf(check([repeated], events, START))).toEqual(["2 start"]);
    expect(pointsOf(check([reminder()], events, START))).toEqual([]);
    const other = { ...repeated, server: "un2" };
    expect(pointsOf(check([other], events, START))).toEqual([]);
  });

  test("the end of a short event is reminded of at its start", () => {
    const daily = reminder({ atStart: false, beforeEndMinutes: 7 * 24 * 60 });
    expect(check([daily], [event("1")], START - DAY).nextAt).toBe(START);
  });
});

test("one reminder per event, and none without a time", () => {
  const about = { id: "2", title: "Elite Arena" };
  const choice = { atStart: true, beforeEndMinutes: null, repeats: false };
  const everyRun = reminder({ repeats: true });
  const changed = withReminder([everyRun], "un1", about, choice, 5);
  expect(changed).toEqual([
    {
      ...choice,
      createdAt: 5,
      eventId: "2",
      server: "un1",
      title: about.title,
    },
  ]);
  expect(withReminder(changed, "un1", about, null, 5)).toEqual([]);
  const empty = { ...choice, atStart: false };
  expect(withReminder(changed, "un1", about, empty, 5)).toEqual([]);
});

test("a reminder for one run goes when that is over", () => {
  const once = reminder();
  const everyRun = reminder({ eventId: "0", repeats: true });
  const elsewhere = reminder({ server: "un2" });
  const all = [once, everyRun, elsewhere];
  const servers = { un1: { events: [event("1")] } };
  expect(withoutPast(all, servers, END - 1)).toBe(all);
  expect(withoutPast(all, servers, END)).toEqual([everyRun, elsewhere]);
});

test("says what happens and how long is left", () => {
  const due = { event: event("1"), server: "un1", title: "Elite Arena" };
  const textOf = (point: ReminderPoint, now: number) => {
    const { definitionId, values } = reminderAlert({ ...due, point }, now);
    const { message, title } = alertContent(
      DEFAULT_ALERT_SETTINGS,
      definitionId,
      values
    );
    return { message, title };
  };
  expect(textOf("start", START)).toEqual({
    message: "Ends in 3 d · un1",
    title: "Elite Arena has started",
  });
  expect(textOf("end", END - HOUR).title).toBe("Elite Arena ends in 1 h");
});
