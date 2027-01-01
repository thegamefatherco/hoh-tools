import { EventCalendar } from "@hoh-tools/events-ui/event-calendar";
import type { EventReminders } from "@hoh-tools/events-ui/reminders";
import { useMemo } from "react";

import { useGameEvents } from "@/hooks/use-game-events";
import { useStorageItem } from "@/hooks/use-storage-item";
import { reminderOf } from "@/lib/alerts/reminder-schedule";
import { changeReminder } from "@/lib/alerts/reminder-store";
import { eventRemindersItem } from "@/lib/alerts/storage";

export const EventsTool = () => {
  const stored = useStorageItem(eventRemindersItem);
  const reminders = useMemo(
    (): EventReminders | undefined =>
      stored && {
        change: (server, event, choice) => {
          void changeReminder(server, event, choice);
        },
        of: (server, event) => reminderOf(stored, server, event),
      },
    [stored]
  );
  return <EventCalendar lists={useGameEvents()} reminders={reminders} />;
};
