import type { GameEventState } from "@hoh-tools/gamedata/proto/game-events";

import { formatDuration } from "./duration.ts";
import { statusAt } from "./event-model.ts";
import type { EventStatus } from "./event-model.ts";

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

const dateTime = new Intl.DateTimeFormat("en", {
  day: "numeric",
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  month: "short",
  weekday: "short",
});
const shortDate = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
});
const year = new Intl.DateTimeFormat("en", { year: "numeric" });
const weekday = new Intl.DateTimeFormat("en", { weekday: "short" });
const fullDate = new Intl.DateTimeFormat("en", { dateStyle: "full" });
const relative = new Intl.RelativeTimeFormat("en");

/** ", 2027" for a moment in another year than `now`. */
const otherYear = (at: number, now: number): string =>
  year.format(at) === year.format(now) ? "" : `, ${year.format(at)}`;

/** "Mon, Dec 21, 14:00", in the player's time zone; "Sat, May 1, 14:00, 2027" in another year. */
export const formatDateTime = (at: number, now: number): string =>
  `${dateTime.format(at)}${otherYear(at, now)}`;
/** "Dec 21", or "Jan 4, 2027" in another year. */
export const formatDay = (at: number, now: number): string =>
  `${shortDate.format(at)}${otherYear(at, now)}`;
/** "Mon". */
export const formatWeekday = (at: number): string => weekday.format(at);
/** "Monday, December 21, 2026". */
export const formatFullDate = (at: number): string => fullDate.format(at);

/** "Ends in 3 d 4 h", "Starts in 2 h", "Ended 5 h ago". */
export const formatCountdown = (
  span: { endsAt: number; startsAt: number },
  now: number
): string => {
  const status = statusAt(span, now);
  if (status === "upcoming") {
    return `Starts in ${formatDuration(span.startsAt - now)}`;
  }
  return status === "running"
    ? `Ends in ${formatDuration(span.endsAt - now)}`
    : `Ended ${formatDuration(now - span.endsAt)} ago`;
};

/** "just now", "5 minutes ago", "2 hours ago", "1 day ago". */
export const timeAgo = (at: number, now: number): string => {
  const minutes = Math.floor((now - at) / MS_PER_MINUTE);
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < MINUTES_PER_HOUR) {
    return relative.format(-minutes, "minute");
  }
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  return hours < HOURS_PER_DAY
    ? relative.format(-hours, "hour")
    : relative.format(-Math.floor(hours / HOURS_PER_DAY), "day");
};

export const STATUS_LABELS: Readonly<Record<EventStatus, string>> = {
  ended: "Ended",
  running: "Running",
  upcoming: "Upcoming",
};

export const STATE_LABELS: Readonly<Record<GameEventState, string>> = {
  active: "Active",
  blocked: "Blocked",
  dismissed: "Dismissed",
  ended: "Ended",
  prepared: "Prepared",
};
