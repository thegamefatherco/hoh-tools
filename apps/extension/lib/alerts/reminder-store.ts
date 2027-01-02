import type { ReminderChoice } from "@hoh-tools/events-ui/reminders";

import { createQueuedUpdater } from "../queued-update";
import type { StoredEvents } from "../save-events";
import { withoutPast, withReminder } from "./reminder-schedule";
import type { EventReminder } from "./reminder-schedule";
import { eventRemindersItem } from "./storage";

/**
 * Changes the player's reminders, from any of the extension's pages. Changes resolve to whether they
 * were saved.
 */

const updateReminders = createQueuedUpdater<readonly EventReminder[]>(
  eventRemindersItem,
  "the event reminders",
  "hoh-tools:event-reminders"
);

export const changeReminder = async (
  server: string,
  event: { id: string; title: string },
  choice: ReminderChoice | null
): Promise<boolean> =>
  await updateReminders((reminders) =>
    withReminder(reminders, server, event, choice, Date.now())
  );

export const removeReminder = async ({
  eventId,
  server,
  title,
}: EventReminder): Promise<boolean> =>
  await changeReminder(server, { id: eventId, title }, null);

export const removePastReminders = async (
  servers: StoredEvents
): Promise<void> => {
  await updateReminders((reminders) =>
    withoutPast(reminders, servers, Date.now())
  );
};
