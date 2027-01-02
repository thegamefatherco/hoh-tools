import { Button } from "@hoh-tools/ui/components/button";
import { ScrollArea } from "@hoh-tools/ui/components/scroll-area";
import { cn } from "@hoh-tools/ui/lib/utils";
import { X } from "lucide-react";
import type { ReactNode } from "react";

import { formatDuration } from "./duration.ts";
import { EventMilestones } from "./event-milestones.tsx";
import { laneLabel, statusAt } from "./event-model.ts";
import type { CalendarEvent, EventPhase } from "./event-model.ts";
import { EventPortal } from "./event-portal.tsx";
import {
  formatCountdown,
  formatDateTime,
  STATE_LABELS,
  STATUS_LABELS,
} from "./format.ts";
import { EventIcon } from "./icons.tsx";
import { portalChanges } from "./portal-model.ts";
import type { RewardContext } from "./reward-text.ts";

const MORE_REGION = {
  "aria-label": "Milestones and portals",
  role: "region",
} as const;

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

/** Dates, countdown, phases, milestones and portals of the selected event. */
export const EventDetails = ({
  context,
  event,
  now,
  onClose,
  reminder,
}: {
  context: RewardContext;
  event: CalendarEvent;
  now: number;
  onClose: () => void;
  /** The control that sets a reminder, where the app can remind. */
  reminder?: ReactNode;
}) => {
  const { milestones = [] } = event;
  const portal = portalChanges(event);
  return (
    <section
      aria-label={`${event.title} details`}
      aria-live="polite"
      className="border-border bg-card grid shrink-0 gap-2 border p-3"
    >
      <div className="flex items-center gap-2">
        <EventIcon className="size-8" name={event.icon} />
        <div className="grid min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{event.title}</h2>
          <p className="text-muted-foreground truncate">
            {laneLabel(event.lane)}
          </p>
        </div>
        <span className="shrink-0 font-medium tabular-nums">
          {formatCountdown(event, now)}
        </span>
        {reminder}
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
        <Fact label="Lasts">
          {formatDuration(event.endsAt - event.startsAt)}
        </Fact>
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
      {(portal !== null || milestones.length > 0) && (
        // Long lists scroll here, so that the timeline stays in view.
        <ScrollArea
          className="max-h-[35cqh]"
          contentClassName="grid gap-3 pr-3"
          viewportProps={MORE_REGION}
        >
          {portal !== null && (
            <EventPortal changes={portal} context={context} />
          )}
          {milestones.map((track) => (
            <EventMilestones context={context} key={track.id} track={track} />
          ))}
        </ScrollArea>
      )}
    </section>
  );
};
