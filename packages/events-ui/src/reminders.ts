import type { CalendarEvent } from "./event-model.ts";

/** When the player wants to hear about an event. */
export interface ReminderChoice {
  atStart: boolean;
  /** Minutes before the event ends; null for no reminder of the end. */
  beforeEndMinutes: number | null;
  /** For every event of the same name, not only this run. */
  repeats: boolean;
}

/** Reminders as the app keeps them; the calendar only shows and changes them. */
export interface EventReminders {
  /** Null takes the reminder away. */
  change: (
    server: string,
    event: CalendarEvent,
    choice: ReminderChoice | null
  ) => void;
  of: (server: string, event: CalendarEvent) => ReminderChoice | null;
}
