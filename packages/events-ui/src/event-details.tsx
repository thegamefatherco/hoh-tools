import { Button } from "@hoh-tools/ui/components/button";
import { cn } from "@hoh-tools/ui/lib/utils";
import { X } from "lucide-react";
import type { ReactNode } from "react";

import { laneLabel, statusAt } from "./event-model.ts";
import type { CalendarEvent, EventPhase } from "./event-model.ts";
import {
  formatCountdown,
  formatDateTime,
  formatDuration,
  STATE_LABELS,
  STATUS_LABELS,
} from "./format.ts";
import { EventIcon } from "./icons.tsx";

const Fact = ({ children, label }: { children: ReactNode; label: string }) => (
  <div>
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="tabular-nums">{children}</dd>
  </div>
);

const PhaseRow = ({ now, phase }: { now: number; phase: EventPhase }) => {
  const status = statusAt(phase, now);
  return (
    <li
      className={cn(
        "border-border flex flex-wrap justify-between gap-x-3 border-t py-1",
        status === "ended" && "text-muted-foreground"
      )}
      title={phase.description}
    >
      <span className={cn(status === "running" && "font-medium")}>
        {phase.name}
      </span>
      <span className="tabular-nums">
        {formatDateTime(phase.startsAt, now)} –{" "}
        {formatDateTime(phase.endsAt, now)} · {STATUS_LABELS[status]}
      </span>
    </li>
  );
};

/** Dates, countdown and phases of the selected event. */
export const EventDetails = ({
  event,
  now,
  onClose,
}: {
  event: CalendarEvent;
  now: number;
  onClose: () => void;
}) => (
  <section
    aria-label={`${event.title} details`}
    aria-live="polite"
    className="border-border bg-card grid shrink-0 gap-2 border p-3"
  >
    <div className="flex items-center gap-2">
      <EventIcon className="size-8" name={event.icon} />
      <div className="grid min-w-0 flex-1">
        <h2 className="truncate text-sm font-semibold">{event.title}</h2>
        <p className="text-muted-foreground truncate">
          {laneLabel(event.lane)}
        </p>
      </div>
      <span className="shrink-0 font-medium tabular-nums">
        {formatCountdown(event, now)}
      </span>
      <Button
        aria-label="Close details"
        onClick={onClose}
        size="icon-sm"
        variant="ghost"
      >
        <X aria-hidden />
      </Button>
    </div>
    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 @lg:grid-cols-4">
      <Fact label="Starts">{formatDateTime(event.startsAt, now)}</Fact>
      <Fact label="Ends">{formatDateTime(event.endsAt, now)}</Fact>
      <Fact label="Lasts">{formatDuration(event.endsAt - event.startsAt)}</Fact>
      <Fact label="State when read">{STATE_LABELS[event.state]}</Fact>
    </dl>
    {event.rule !== null && (
      <p>
        <span className="font-medium">{event.rule.name}:</span>{" "}
        {event.rule.description}
      </p>
    )}
    {event.phases.length > 0 && (
      <ol aria-label="Phases">
        {event.phases.map((phase) => (
          <PhaseRow key={phase.name} now={now} phase={phase} />
        ))}
      </ol>
    )}
  </section>
);
