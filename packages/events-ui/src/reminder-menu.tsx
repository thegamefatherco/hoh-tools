import { Button } from "@hoh-tools/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@hoh-tools/ui/components/dropdown-menu";
import { Bell, BellRing } from "lucide-react";

import type { CalendarEvent } from "./event-model.ts";
import type { ReminderChoice } from "./reminders.ts";

const MS_PER_MINUTE = 60_000;
const NEVER = 0;
const BEFORE_END = [
  { label: "No reminder", minutes: NEVER },
  { label: "1 hour before", minutes: 60 },
  { label: "3 hours before", minutes: 180 },
  { label: "1 day before", minutes: 1440 },
] as const;
const NO_CHOICE: ReminderChoice = {
  atStart: false,
  beforeEndMinutes: null,
  repeats: false,
};

/** Picks when to be reminded of an event. */
export const ReminderMenu = ({
  choice,
  event,
  now,
  onChange,
}: {
  choice: ReminderChoice | null;
  event: CalendarEvent;
  now: number;
  /** Null takes the reminder away. */
  onChange: (choice: ReminderChoice | null) => void;
}) => {
  const current = choice ?? NO_CHOICE;
  const change = (part: Partial<ReminderChoice>): void => {
    const next = { ...current, ...part };
    const isEmpty = !next.atStart && next.beforeEndMinutes === null;
    onChange(isEmpty ? null : next);
  };
  const label =
    choice === null
      ? `Remind me of ${event.title}`
      : `Change the reminder for ${event.title}`;
  const Icon = choice === null ? Bell : BellRing;
  /** Too late for this run, which doesn't matter for the next ones. */
  const isPast = (at: number): boolean => !current.repeats && at <= now;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={label}
            size="icon-sm"
            title={label}
            variant={choice === null ? "ghost" : "secondary"}
          />
        }
      >
        <Icon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuCheckboxItem
          checked={current.atStart}
          disabled={!current.atStart && isPast(event.startsAt)}
          onCheckedChange={(atStart) => {
            change({ atStart });
          }}
        >
          When it starts
        </DropdownMenuCheckboxItem>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Before it ends</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            onValueChange={(minutes: number) => {
              change({ beforeEndMinutes: minutes === NEVER ? null : minutes });
            }}
            value={current.beforeEndMinutes ?? NEVER}
          >
            {BEFORE_END.map(({ label: text, minutes }) => (
              <DropdownMenuRadioItem
                disabled={
                  minutes !== NEVER &&
                  isPast(event.endsAt - minutes * MS_PER_MINUTE)
                }
                key={minutes}
                value={minutes}
              >
                {text}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={current.repeats}
          disabled={choice === null}
          onCheckedChange={(repeats) => {
            change({ repeats });
          }}
        >
          Every time it runs
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
