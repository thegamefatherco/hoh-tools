import { ConfirmButton } from "@hoh-tools/equipment-ui/confirm-button";
import { Button } from "@hoh-tools/ui/components/button";
import { useId } from "react";

import type { EventReminder } from "@/lib/alerts/reminder-schedule";
import { removeReminder } from "@/lib/alerts/reminder-store";

import { reportSave } from "../report-save";
import { EVENTS_TOOL_ID, useOpenTool } from "../tool-navigation";

const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

const beforeEnd = (minutes: number): string => {
  const hours = minutes / MINUTES_PER_HOUR;
  return hours < HOURS_PER_DAY
    ? `${hours} h before it ends`
    : `${hours / HOURS_PER_DAY} d before it ends`;
};

/** "un1 · at the start, 3 h before it ends · every time". */
const detailsOf = ({
  atStart,
  beforeEndMinutes,
  repeats,
  server,
}: EventReminder): string => {
  const times = [
    ...(atStart ? ["at the start"] : []),
    ...(beforeEndMinutes === null ? [] : [beforeEnd(beforeEndMinutes)]),
  ].join(", ");
  return [server, times, ...(repeats ? ["every time"] : [])].join(" · ");
};

/** The events the player is reminded of; they are picked in the event calendar. */
export const ReminderList = ({
  reminders,
}: {
  reminders: readonly EventReminder[];
}) => {
  const headingId = useId();
  const openTool = useOpenTool();
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium" id={headingId}>
        Events you follow
      </h3>
      {reminders.length === 0 ? (
        <p className="text-muted-foreground text-xs">
          None yet. Select an event in the calendar and press its bell.
        </p>
      ) : (
        <ul aria-labelledby={headingId} className="flex flex-col gap-2">
          {reminders.map((reminder) => (
            <li
              className="flex items-center gap-1 border p-2 text-xs"
              key={`${reminder.server}|${reminder.eventId}`}
            >
              <span className="grid min-w-0 flex-1">
                <span className="truncate" title={reminder.title}>
                  {reminder.title}
                </span>
                <span className="text-muted-foreground">
                  {detailsOf(reminder)}
                </span>
              </span>
              <ConfirmButton
                label={`Delete: ${reminder.title}`}
                onConfirm={() => {
                  void reportSave(
                    removeReminder(reminder),
                    "Could not delete the reminder."
                  );
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <Button
        className="self-start"
        onClick={() => {
          openTool(EVENTS_TOOL_ID);
        }}
        size="sm"
        variant="outline"
      >
        Open the event calendar
      </Button>
    </div>
  );
};
