import { LANES } from "./event-model.ts";
import type { CalendarEvent, LaneId } from "./event-model.ts";

/** Where events go on the timeline: day columns, and rows of bars per lane. */

const MS_PER_DAY = 86_400_000;
/** How far the timeline reaches from today; some events run for a year. */
const PAST_DAYS = 14;
const FUTURE_DAYS = 42;

/** One bar: an event, or one phase of it. */
export interface TimelineBar {
  endsAt: number;
  event: CalendarEvent;
  key: string;
  /** The phase's name or the event's rule, shown under the title. */
  note: string | null;
  startsAt: number;
}

export interface TimelineLane {
  id: LaneId;
  label: string;
  /** Bars of a row never overlap. */
  rows: TimelineBar[][];
}

/** Local midnight `offset` days from the day of `at`. Days can last 23 or 25 hours. */
const midnight = (at: number, offset = 0): number => {
  const date = new Date(at);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + offset
  ).getTime();
};

/**
 * The local midnights that bound the day columns: n + 1 of them for n days. Covers today and
 * every event, but at most two weeks back and six weeks ahead.
 */
export const dayBounds = (
  events: readonly CalendarEvent[],
  now: number
): number[] => {
  const earliest = Math.min(now, ...events.map((event) => event.startsAt));
  const latest = Math.max(now, ...events.map((event) => event.endsAt));
  const first = Math.max(midnight(earliest), midnight(now, -PAST_DAYS));
  // An event that ends at midnight does not need the day after.
  const last = Math.min(midnight(latest - 1, 1), midnight(now, FUTURE_DAYS));
  const end = Math.max(last, midnight(now, 1));
  const bounds: number[] = [];
  for (let day = first; day <= end; day = midnight(day, 1)) {
    bounds.push(day);
  }
  return bounds;
};

/** A moment as a number of day columns from the left, kept on the timeline. */
export const dayPosition = (bounds: readonly number[], at: number): number => {
  const days = bounds.length - 1;
  const next = bounds.findIndex((bound) => bound > at);
  if (next === 0) {
    return 0;
  }
  if (next === -1) {
    return days;
  }
  const start = bounds[next - 1] ?? at;
  const end = bounds[next] ?? start + MS_PER_DAY;
  return next - 1 + (at - start) / (end - start);
};

const barsOf = (event: CalendarEvent): TimelineBar[] =>
  event.phases.length === 0
    ? [
        {
          endsAt: event.endsAt,
          event,
          key: event.id,
          note: event.rule?.name ?? null,
          startsAt: event.startsAt,
        },
      ]
    : event.phases.map((phase) => ({
        endsAt: phase.endsAt,
        event,
        key: `${event.id}-${phase.name}`,
        note: phase.name,
        startsAt: phase.startsAt,
      }));

/** Puts each bar in a free row, the one its event had last time (Arena after Arena) if it can. */
const packRows = (bars: readonly TimelineBar[]): TimelineBar[][] => {
  const rows: TimelineBar[][] = [];
  const sorted = bars.toSorted(
    (left, right) =>
      left.startsAt - right.startsAt ||
      left.event.title.localeCompare(right.event.title)
  );
  for (const bar of sorted) {
    const free = rows.filter(
      (row) => (row.at(-1)?.endsAt ?? 0) <= bar.startsAt
    );
    const row =
      free.find((entry) => entry.at(-1)?.event.title === bar.event.title) ??
      free[0];
    if (row === undefined) {
      rows.push([bar]);
    } else {
      row.push(bar);
    }
  }
  return rows;
};

/** The lanes that have anything to show between the first and the last day. */
export const timelineLanes = (
  events: readonly CalendarEvent[],
  bounds: readonly number[]
): TimelineLane[] => {
  const first = bounds[0] ?? 0;
  const last = bounds.at(-1) ?? 0;
  const bars = events
    .flatMap(barsOf)
    .filter((bar) => bar.endsAt > first && bar.startsAt < last);
  return LANES.map(({ id, label }) => ({
    id,
    label,
    rows: packRows(bars.filter((bar) => bar.event.lane === id)),
  })).filter((lane) => lane.rows.length > 0);
};
