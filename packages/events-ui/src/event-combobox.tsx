import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@hoh-tools/ui/components/combobox";
import { cn } from "@hoh-tools/ui/lib/utils";
import { useDeferredValue, useMemo, useState } from "react";

import {
  bySearchOrder,
  laneLabel,
  matchesQuery,
  statusAt,
} from "./event-model.ts";
import type { CalendarEvent } from "./event-model.ts";
import { formatDay, STATUS_LABELS } from "./format.ts";
import { EventIcon } from "./icons.tsx";

/** Input changes that come from typing, not from picking an item. */
const TYPED_REASONS: ReadonlySet<string> = new Set([
  "input-change",
  "input-clear",
  "clear-press",
]);

const isSameEvent = (item: CalendarEvent, value: CalendarEvent): boolean =>
  item.id === value.id;

const eventLabel = (event: CalendarEvent): string => event.title;

const EventOption = ({ event, now }: { event: CalendarEvent; now: number }) => {
  const status = statusAt(event, now);
  return (
    <ComboboxItem className="pr-2" value={event}>
      <EventIcon name={event.icon} />
      <span className="grid min-w-0 flex-1">
        <span className="truncate font-medium">{event.title}</span>
        <span className="text-muted-foreground truncate">
          {event.rule?.name ?? laneLabel(event.lane)}
        </span>
      </span>
      <span className="grid shrink-0 justify-items-end tabular-nums">
        <span>
          {formatDay(event.startsAt, now)} – {formatDay(event.endsAt, now)}
        </span>
        <span
          className={cn(
            status === "running" ? "text-fb-green" : "text-muted-foreground"
          )}
        >
          {STATUS_LABELS[status]}
        </span>
      </span>
    </ComboboxItem>
  );
};

/** Searches every event, the hidden ones too; picking one clears the text so it can be picked again. */
export const EventCombobox = ({
  className,
  events,
  now,
  onPick,
}: {
  className?: string;
  events: readonly CalendarEvent[];
  now: number;
  onPick: (event: CalendarEvent) => void;
}) => {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const matches = useMemo(
    () =>
      events
        .filter((event) => matchesQuery(event, deferredSearch))
        .toSorted(bySearchOrder(now)),
    [deferredSearch, events, now]
  );

  return (
    <Combobox<CalendarEvent>
      autoHighlight
      filter={null}
      inputValue={search}
      isItemEqualToValue={isSameEvent}
      itemToStringLabel={eventLabel}
      items={matches}
      onInputValueChange={(text, details) => {
        if (TYPED_REASONS.has(details.reason)) {
          setSearch(text);
        }
      }}
      onValueChange={(event) => {
        setSearch("");
        if (event !== null) {
          onPick(event);
        }
      }}
      value={null}
    >
      <ComboboxInput
        aria-label="Find an event"
        className={cn("w-full", className)}
        placeholder="Find an event"
        showClear={search !== ""}
      />
      <ComboboxContent className="min-w-72">
        <ComboboxEmpty>No event matches.</ComboboxEmpty>
        <ComboboxList>
          {(event: CalendarEvent) => (
            <EventOption event={event} key={event.id} now={now} />
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
};
