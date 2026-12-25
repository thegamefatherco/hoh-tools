import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import type { GameEvent } from "@hoh-tools/gamedata/proto/game-events";

import { toCalendarEvent } from "./event-model.ts";
import type { CalendarEvent } from "./event-model.ts";
import { loadSampleEvents } from "./sample-events.ts";
import { dayBounds, dayPosition, timelineLanes } from "./timeline.ts";

const previousZone = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "Europe/Bucharest";
});
afterAll(() => {
  process.env.TZ = previousZone;
});

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 20, 8);

const rawEvents = await loadSampleEvents();
const events = rawEvents.map(toCalendarEvent);

const event = (startsAt: number, endsAt: number): CalendarEvent =>
  toCalendarEvent({
    components: ["PvpEventComponentDTO"],
    definitionId: "PvP",
    endsAt,
    id: String(startsAt),
    startsAt,
    state: "active",
  } satisfies GameEvent);

describe("dayBounds", () => {
  test("reaches two weeks back and six ahead at most", () => {
    const bounds = dayBounds(
      [event(Date.UTC(2026, 4, 1), Date.UTC(2027, 4, 1))],
      NOW
    );
    expect(new Date(bounds[0] ?? 0)).toEqual(new Date(2026, 11, 6));
    expect(new Date(bounds.at(-1) ?? 0)).toEqual(new Date(2027, 0, 31));
  });

  test("always has today", () => {
    expect(dayBounds([], NOW)).toEqual([
      new Date(2026, 11, 20).getTime(),
      new Date(2026, 11, 21).getTime(),
    ]);
  });

  test("leaves out the day after an event that ends at midnight", () => {
    const end = new Date(2026, 11, 23).getTime();
    expect(dayBounds([event(NOW, end)], NOW).at(-1)).toBe(end);
  });

  test("keeps one column per day when the clocks change", () => {
    const start = new Date(2026, 9, 24).getTime();
    const bounds = dayBounds(
      [event(start, new Date(2026, 9, 27).getTime())],
      start
    );
    expect(
      bounds
        .slice(1)
        .map((bound, index) => (bound - (bounds[index] ?? 0)) / HOUR)
    ).toEqual([24, 25, 24]);
    expect(dayPosition(bounds, (bounds[1] ?? 0) + 12.5 * HOUR)).toBe(1.5);
  });
});

describe("dayPosition", () => {
  test("stays on the timeline", () => {
    const bounds = dayBounds([], NOW);
    expect(dayPosition(bounds, (bounds[0] ?? 0) - HOUR)).toBe(0);
    expect(dayPosition(bounds, bounds[0] ?? 0)).toBe(0);
    expect(dayPosition(bounds, bounds[1] ?? 0)).toBe(1);
    expect(dayPosition(bounds, (bounds[1] ?? 0) + HOUR)).toBe(1);
  });
});

describe("timelineLanes", () => {
  test("lays a real startup out like the game's calendar", () => {
    const bounds = dayBounds(events, NOW);
    const lanes = timelineLanes(
      events.filter((entry) => entry.lane !== "extra"),
      bounds
    );
    const rows = Object.fromEntries(
      lanes.map((lane) => [
        lane.id,
        lane.rows.map((row) => row.map((bar) => bar.note ?? bar.event.title)),
      ])
    );
    expect(rows).toMatchObject({
      arena: [
        ["Arena", "Arena"],
        ["Heal Curse", "Damage Over Time Boost"],
      ],
      atlantis: [["Preparation Phase", "Conflict Phase", "Resolution Phase"]],
      culture: [["Arabia - Petra", "Vikings - Yggdrasil"]],
      hunt: [["Treasure Hunt", "Treasure Hunt", "Treasure Hunt"]],
      pass: [["Clues of the Crown"]],
      promotion: [["Alexander the Great"]],
      seasonal: [["Mycroft's Secret Line"]],
    });
  });

  test("never overlaps bars of a row", () => {
    for (const lane of timelineLanes(events, dayBounds(events, NOW))) {
      for (const row of lane.rows) {
        for (const [index, bar] of row.entries()) {
          expect(bar.startsAt).toBeGreaterThanOrEqual(
            row[index - 1]?.endsAt ?? 0
          );
        }
      }
    }
  });

  test("drops events that ended before the first day", () => {
    const old = event(NOW - 40 * 24 * HOUR, NOW - 30 * 24 * HOUR);
    expect(timelineLanes([old], dayBounds([old], NOW))).toEqual([]);
  });
});
