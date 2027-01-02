import { EventCalendar } from "@hoh-tools/events-ui/event-calendar";
import type { EventReminders } from "@hoh-tools/events-ui/reminders";
import { useMemo } from "react";

import { useGameEvents } from "@/hooks/use-game-events";
import { useStorageItem } from "@/hooks/use-storage-item";
import { reminderOf } from "@/lib/alerts/reminder-schedule";
import { changeReminder } from "@/lib/alerts/reminder-store";
import { eventRemindersItem } from "@/lib/alerts/storage";

import { NotReady } from "./not-ready";
import { reportSave } from "./report-save";

export const EventsTool = () => {
  const events = useGameEvents();
  const stored = useStorageItem(eventRemindersItem);
  const chosen = stored.status === "ready" ? stored.value : undefined;
  const reminders = useMemo(
    (): EventReminders | undefined =>
      chosen && {
        change: (server, event, choice) => {
          void reportSave(
            changeReminder(server, event, choice),
            "Could not save the reminder."
          );
        },
        of: (server, event) => reminderOf(chosen, server, event),
      },
    [chosen]
  );
  return events.status === "ready" ? (
    <EventCalendar lists={events.value} reminders={reminders} />
  ) : (
    <NotReady
      onRetry={events.handleRetry}
      state={events}
      title="Could not read the events"
    />
  );
};
