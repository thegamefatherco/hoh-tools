import { Button } from "@hoh-tools/ui/components/button";
import { ScrollArea } from "@hoh-tools/ui/components/scroll-area";
import { cn } from "@hoh-tools/ui/lib/utils";
import { BellRing, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { CSSProperties } from "react";

import { statusAt } from "./event-model.ts";
import type { CalendarEvent } from "./event-model.ts";
import {
  formatDateTime,
  formatDay,
  formatFullDate,
  formatWeekday,
  STATUS_LABELS,
} from "./format.ts";
import { EventIcon } from "./icons.tsx";
import { dayBounds, dayPosition, timelineLanes } from "./timeline.ts";
import type { TimelineBar, TimelineLane } from "./timeline.ts";

const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;
/** Days kept visible to the left of the day scrolled to. */
const LEAD_DAYS = 0.5;

/** A week fills a wide timeline; a narrow one shows fewer days. */
const DAY_WIDTH = "max(6rem, calc(100cqw / 7))";
const HATCH =
  "repeating-linear-gradient(-45deg, transparent 0 5px, color-mix(in oklab, var(--lane) 24%, transparent) 5px 10px)";
const GRID =
  "repeating-linear-gradient(to right, var(--border) 0 1px, transparent 1px var(--day))";

/** The viewport is focusable while it overflows, so the arrow keys can scroll it. */
const TIMELINE_REGION = {
  "aria-label": "Event timeline",
  role: "region",
} as const;

const days = (count: number): string => `calc(var(--day) * ${count})`;

/** A request to show an event; a new object each time, so the same event can be shown again. */
export interface JumpTarget {
  eventId: string;
}

const barLabel = (
  bar: TimelineBar,
  now: number,
  hasReminder: boolean
): string =>
  [
    bar.event.title,
    bar.note,
    `${formatDateTime(bar.startsAt, now)} – ${formatDateTime(bar.endsAt, now)}`,
    STATUS_LABELS[statusAt(bar, now)],
    hasReminder ? "Reminder set" : null,
  ]
    .filter((part) => part !== null)
    .join(", ");

const Bar = ({
  bar,
  bounds,
  hasReminder,
  isSelected,
  now,
  onSelect,
}: {
  bar: TimelineBar;
  bounds: readonly number[];
  hasReminder: boolean;
  isSelected: boolean;
  now: number;
  onSelect: (event: CalendarEvent) => void;
}) => {
  const left = dayPosition(bounds, bar.startsAt);
  const width = dayPosition(bounds, bar.endsAt) - left;
  const status = statusAt(bar, now);
  const label = barLabel(bar, now, hasReminder);
  return (
    <button
      aria-label={label}
      aria-pressed={isSelected}
      className={cn(
        "focus-visible:ring-ring absolute inset-y-0.5 flex items-center border-l-4 border-(--lane) bg-[color-mix(in_oklab,var(--lane)_46%,var(--background))] pr-1.5 pl-1 text-left outline-none hover:bg-[color-mix(in_oklab,var(--lane)_58%,var(--background))] focus-visible:ring-2",
        status === "upcoming" &&
          "bg-[color-mix(in_oklab,var(--lane)_20%,var(--background))]",
        status === "ended" && "opacity-60",
        isSelected && "ring-foreground z-10 ring-2"
      )}
      data-event-id={bar.event.id}
      onClick={() => {
        onSelect(bar.event);
      }}
      style={{
        backgroundImage: status === "upcoming" ? HATCH : undefined,
        left: days(left),
        width: `calc(${days(width)} - 2px)`,
      }}
      title={label}
      type="button"
    >
      <span className="sticky left-1 flex max-w-full min-w-0 items-center gap-1.5">
        <EventIcon name={bar.event.icon} />
        <span className="grid min-w-0 leading-tight">
          <span className="truncate font-medium">{bar.event.title}</span>
          {bar.note !== null && (
            <span className="truncate text-[0.6875rem]">{bar.note}</span>
          )}
        </span>
        {hasReminder && <BellRing aria-hidden className="size-3 shrink-0" />}
      </span>
    </button>
  );
};

const Lane = ({
  bounds,
  lane,
  now,
  onSelect,
  remindedIds,
  selectedId,
}: {
  bounds: readonly number[];
  lane: TimelineLane;
  now: number;
  onSelect: (event: CalendarEvent) => void;
  remindedIds: ReadonlySet<string>;
  selectedId: string | null;
}) => (
  <section
    aria-label={lane.label}
    className="pb-2"
    style={{ "--lane": `var(--event-${lane.id})` } as CSSProperties}
  >
    <h3 className="text-muted-foreground sticky left-0 z-10 w-fit px-2 py-0.5 text-[0.6875rem] font-medium">
      {lane.label}
    </h3>
    {lane.rows.map((row) => (
      <div className="relative h-10" key={row[0]?.key}>
        {row.map((bar) => (
          <Bar
            bar={bar}
            bounds={bounds}
            hasReminder={remindedIds.has(bar.event.id)}
            isSelected={bar.event.id === selectedId}
            key={bar.key}
            now={now}
            onSelect={onSelect}
          />
        ))}
      </div>
    ))}
  </section>
);

const DayHeader = ({
  bounds,
  today,
}: {
  bounds: readonly number[];
  today: number;
}) => (
  <div className="bg-background border-border sticky top-0 z-20 flex border-b">
    {bounds.slice(0, -1).map((day, index) => (
      <div
        aria-current={index === today ? "date" : undefined}
        className={cn(
          "border-border grid w-(--day) shrink-0 justify-items-center border-l py-1",
          index === today && "bg-primary text-primary-foreground"
        )}
        key={day}
        title={formatFullDate(day)}
      >
        <span className="font-semibold">{formatWeekday(day)}</span>
        <span
          className={cn(
            "tabular-nums",
            index !== today && "text-muted-foreground"
          )}
        >
          {formatDay(day, day)}
        </span>
      </div>
    ))}
  </div>
);

const scrollBehavior = (): ScrollBehavior =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

const scrollToDay = (
  scroller: HTMLElement,
  dayCount: number,
  position: number,
  options: { behavior: ScrollBehavior; top?: number }
): void => {
  const dayWidth = scroller.scrollWidth / dayCount;
  scroller.scrollTo({ ...options, left: (position - LEAD_DAYS) * dayWidth });
};

/** The scroll offset that puts an event's first bar halfway down the timeline. */
const topOf = (scroller: HTMLElement, eventId: string): number => {
  const bar = scroller.querySelector(
    `[data-event-id="${CSS.escape(eventId)}"]`
  );
  if (bar === null) {
    return 0;
  }
  const offset =
    bar.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  return scroller.scrollTop + offset - scroller.clientHeight / 2;
};

/** The events on day columns, in lanes; scrolls both ways under a fixed day header. */
export const EventTimeline = ({
  events,
  jump,
  now,
  onSelect,
  remindedIds,
  selectedId,
}: {
  events: readonly CalendarEvent[];
  jump: JumpTarget | null;
  now: number;
  onSelect: (event: CalendarEvent) => void;
  /** Events the player will be reminded of. */
  remindedIds: ReadonlySet<string>;
  selectedId: string | null;
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const bounds = useMemo(() => dayBounds(events, now), [events, now]);
  const lanes = useMemo(() => timelineLanes(events, bounds), [bounds, events]);
  const dayCount = bounds.length - 1;
  const nowPosition = dayPosition(bounds, now);
  const today = Math.floor(nowPosition);

  const scrollByWeek = (direction: -1 | 1): void => {
    const scroller = scrollerRef.current;
    scroller?.scrollBy({
      behavior: scrollBehavior(),
      left: (direction * DAYS_PER_WEEK * scroller.scrollWidth) / dayCount,
    });
  };

  // Opens at today. Later, showing older events adds days on the left: keep the same days in view.
  const firstDay = bounds[0] ?? now;
  const shownFirstDay = useRef<number | null>(null);
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const previous = shownFirstDay.current;
    shownFirstDay.current = firstDay;
    if (scroller === null || previous === firstDay) {
      return;
    }
    if (previous === null) {
      scrollToDay(scroller, dayCount, today, { behavior: "instant" });
      return;
    }
    const addedDays = Math.round((previous - firstDay) / MS_PER_DAY);
    scroller.scrollLeft += (addedDays * scroller.scrollWidth) / dayCount;
  }, [dayCount, firstDay, today]);

  // Read when a jump is asked for, so that later changes don't repeat the jump.
  const latest = useRef({ bounds, events, now });
  useLayoutEffect(() => {
    latest.current = { bounds, events, now };
  }, [bounds, events, now]);
  useEffect(() => {
    const scroller = scrollerRef.current;
    const { current } = latest;
    const event = current.events.find((entry) => entry.id === jump?.eventId);
    if (scroller === null || event === undefined) {
      return;
    }
    // A running event may have started weeks ago: show today's part of it.
    const at =
      statusAt(event, current.now) === "running" ? current.now : event.startsAt;
    // Opening the details resizes the timeline, which would cancel a smooth scroll: start after.
    const frame = requestAnimationFrame(() => {
      scrollToDay(
        scroller,
        current.bounds.length - 1,
        Math.floor(dayPosition(current.bounds, at)),
        { behavior: scrollBehavior(), top: topOf(scroller, event.id) }
      );
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [jump]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-1">
        <Button
          aria-label="Back a week"
          onClick={() => {
            scrollByWeek(-1);
          }}
          size="icon-sm"
          variant="outline"
        >
          <ChevronLeft aria-hidden />
        </Button>
        <Button
          onClick={() => {
            if (scrollerRef.current !== null) {
              scrollToDay(scrollerRef.current, dayCount, today, {
                behavior: scrollBehavior(),
              });
            }
          }}
          size="sm"
          variant="outline"
        >
          Today
        </Button>
        <Button
          aria-label="Forward a week"
          onClick={() => {
            scrollByWeek(1);
          }}
          size="icon-sm"
          variant="outline"
        >
          <ChevronRight aria-hidden />
        </Button>
        <span className="text-muted-foreground ml-auto flex items-center gap-1.5">
          <span
            aria-hidden
            className="border-border size-3 border"
            style={
              {
                "--lane": "var(--foreground)",
                backgroundImage: HATCH,
              } as CSSProperties
            }
          />
          Not started yet
        </span>
      </div>
      <ScrollArea
        className="border-border flex-1 border"
        contentClassName="grid min-h-full"
        orientation="both"
        viewportClassName="@container overscroll-contain"
        viewportProps={TIMELINE_REGION}
        viewportRef={scrollerRef}
      >
        <div
          className="relative isolate min-h-full"
          style={
            {
              "--day": DAY_WIDTH,
              backgroundImage: GRID,
              width: days(dayCount),
            } as CSSProperties
          }
        >
          <div
            aria-hidden
            className="bg-foreground/5 absolute inset-y-0 -z-10"
            style={{ left: days(today), width: "var(--day)" }}
          />
          <DayHeader bounds={bounds} today={today} />
          {lanes.map((lane) => (
            <Lane
              bounds={bounds}
              key={lane.id}
              lane={lane}
              now={now}
              onSelect={onSelect}
              remindedIds={remindedIds}
              selectedId={selectedId}
            />
          ))}
          <div
            aria-hidden
            className="bg-foreground pointer-events-none absolute inset-y-0 -z-5 w-px"
            style={{ left: days(nowPosition) }}
          />
        </div>
      </ScrollArea>
    </div>
  );
};
