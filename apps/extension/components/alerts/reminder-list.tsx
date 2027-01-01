import { Button } from "@hoh-tools/ui/components/button";
import { Trash2 } from "lucide-react";
import { useId, useState } from "react";

import type { EventReminder } from "@/lib/alerts/reminder-schedule";
import { removeReminder } from "@/lib/alerts/reminder-store";
import type { SoundLibrary } from "@/lib/alerts/sound-library";

import { EVENTS_TOOL_ID, useOpenTool } from "../tool-navigation";
import { SoundMenu } from "./sound-menu";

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
  onSoundChange,
  reminders,
  soundId,
  sounds,
}: {
  onSoundChange: (soundId: string | undefined) => void;
  reminders: readonly EventReminder[];
  soundId: string | undefined;
  sounds: SoundLibrary;
}) => {
  const headingId = useId();
  const openTool = useOpenTool();
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-xs font-medium" id={headingId}>
          Event reminders
        </h2>
        <SoundMenu
          description="Event reminders"
          onChange={onSoundChange}
          onProblem={setProblem}
          soundId={soundId}
          sounds={sounds}
        />
      </div>
      {problem === null ? null : (
        <p className="text-destructive text-xs" role="alert">
          {problem}
        </p>
      )}
      {reminders.length === 0 ? (
        <p className="text-muted-foreground text-xs">
          None yet. Select an event in the calendar and press its bell.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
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
              <Button
                aria-label={`Delete: ${reminder.title}`}
                onClick={() => {
                  void removeReminder(reminder);
                }}
                size="icon-sm"
                title="Delete"
                variant="ghost"
              >
                <Trash2 aria-hidden />
              </Button>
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
    </section>
  );
};
