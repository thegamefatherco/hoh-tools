import { formatDuration } from "@hoh-tools/events-ui/duration";
import { titleOf } from "@hoh-tools/events-ui/event-model";
import type { ReminderChoice } from "@hoh-tools/events-ui/reminders";
import type { GameEvent } from "@hoh-tools/gamedata/proto/game-events";

import type { TemplateValues } from "./alert-template";

/** Which event reminders are due, and when the next one is. */

export interface EventReminder extends ReminderChoice {
  /** What was over before this moment is not reported. */
  createdAt: number;
  /** The run it was set for. */
  eventId: string;
  server: string;
  /** The event's name, which every run shares. */
  title: string;
}

/** When the sent reminders were due, by `sentKey`. */
export type SentReminders = Readonly<Record<string, number>>;

export type ReminderPoint = "end" | "start";

export interface DueReminder {
  event: GameEvent;
  point: ReminderPoint;
  server: string;
  title: string;
}

export interface ReminderCheck {
  due: DueReminder[];
  /** When the next one is due, or null when none is. */
  nextAt: number | null;
  sent: SentReminders;
}

const MS_PER_MINUTE = 60_000;

const sentKey = (
  server: string,
  eventId: string,
  point: ReminderPoint
): string => [server, eventId, point].join("|");

const isAbout = (
  reminder: EventReminder,
  server: string,
  event: { id: string; title: string }
): boolean =>
  reminder.server === server &&
  (reminder.repeats
    ? reminder.title === event.title
    : reminder.eventId === event.id);

export const reminderOf = (
  reminders: readonly EventReminder[],
  server: string,
  event: { id: string; title: string }
): EventReminder | null =>
  reminders.find((reminder) => isAbout(reminder, server, event)) ?? null;

/** The reminders with one event's replaced; `choice` null takes it away. */
export const withReminder = (
  reminders: readonly EventReminder[],
  server: string,
  event: { id: string; title: string },
  choice: ReminderChoice | null,
  now: number
): EventReminder[] => {
  const others = reminders.filter(
    (reminder) =>
      !isAbout(reminder, server, event) &&
      // One for every run takes the place of those for single runs.
      !(
        choice?.repeats === true &&
        reminder.server === server &&
        reminder.title === event.title
      )
  );
  const isEmpty =
    choice === null || (!choice.atStart && choice.beforeEndMinutes === null);
  return isEmpty
    ? others
    : [
        ...others,
        {
          ...choice,
          createdAt: now,
          eventId: event.id,
          server,
          title: event.title,
        },
      ];
};

/**
 * The reminders that can still come. One for a single run goes once its event is over, or when the
 * game has dropped it. Returns the same list when nothing goes.
 */
export const withoutPast = (
  reminders: readonly EventReminder[],
  servers: Readonly<Record<string, { events: readonly GameEvent[] }>>,
  now: number
): readonly EventReminder[] => {
  const left = reminders.filter(({ eventId, repeats, server }) => {
    const events = servers[server]?.events;
    return (
      repeats ||
      events === undefined ||
      events.some(({ endsAt, id }) => id === eventId && endsAt > now)
    );
  });
  return left.length === reminders.length ? reminders : left;
};

const pointsOf = (
  { atStart, beforeEndMinutes }: EventReminder,
  { endsAt, startsAt }: GameEvent
): { at: number; point: ReminderPoint }[] => [
  ...(atStart ? [{ at: startsAt, point: "start" as const }] : []),
  ...(beforeEndMinutes === null
    ? []
    : [
        {
          // An event can be shorter than that.
          at: Math.max(startsAt, endsAt - beforeEndMinutes * MS_PER_MINUTE),
          point: "end" as const,
        },
      ]),
];

/**
 * A reminder the browser slept through is still due while its event runs. One that was sent is due
 * again only when the game has moved the event.
 */
export const checkReminders = (
  reminders: readonly EventReminder[],
  servers: Readonly<Record<string, { events: readonly GameEvent[] }>>,
  sent: SentReminders,
  now: number
): ReminderCheck => {
  const due: DueReminder[] = [];
  const nextSent: Record<string, number> = {};
  let nextAt = Number.POSITIVE_INFINITY;
  for (const [server, { events }] of Object.entries(servers)) {
    for (const event of events) {
      const title = titleOf(event.definitionId);
      const reminder = reminderOf(reminders, server, { id: event.id, title });
      if (
        reminder === null ||
        event.state === "dismissed" ||
        event.endsAt <= now
      ) {
        continue;
      }
      for (const { at, point } of pointsOf(reminder, event)) {
        const key = sentKey(server, event.id, point);
        const isSent = sent[key] === at;
        if (at > now) {
          nextAt = Math.min(nextAt, at);
        } else if (isSent) {
          nextSent[key] = at;
        } else if (at >= reminder.createdAt) {
          nextSent[key] = at;
          due.push({ event, point, server, title });
        }
      }
    }
  }
  return {
    due,
    nextAt: nextAt === Number.POSITIVE_INFINITY ? null : nextAt,
    sent: nextSent,
  };
};

/** Which of the alerts a reminder is, and what its text can say. */
export const reminderAlert = (
  { event: { endsAt }, point, server, title }: DueReminder,
  now: number
): { definitionId: string; values: TemplateValues } => ({
  definitionId: point === "start" ? "event-start" : "event-end",
  values: { name: title, time: formatDuration(endsAt - now), world: server },
});
