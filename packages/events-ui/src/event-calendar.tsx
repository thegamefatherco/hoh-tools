import type { RewardProfile } from "@hoh-tools/gamedata/proto/event-details";
import type { GameEvent } from "@hoh-tools/gamedata/proto/game-events";
import { Checkbox } from "@hoh-tools/ui/components/checkbox";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@hoh-tools/ui/components/empty";
import { Label } from "@hoh-tools/ui/components/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";
import { useId, useMemo, useState } from "react";

import { EventCombobox } from "./event-combobox.tsx";
import { EventDetails } from "./event-details.tsx";
import { statusAt, toCalendarEvent } from "./event-model.ts";
import type { CalendarEvent } from "./event-model.ts";
import { EventTimeline } from "./event-timeline.tsx";
import type { JumpTarget } from "./event-timeline.tsx";
import { timeAgo } from "./format.ts";
import { ReminderMenu } from "./reminder-menu.tsx";
import type { EventReminders } from "./reminders.ts";
import type { RewardContext } from "./reward-text.ts";
import { useNow } from "./use-now.ts";

/** The events a server listed, and when. */
export interface EventList {
  events: readonly GameEvent[];
  /** What decides the player's rewards, where it is known. */
  profile?: RewardProfile;
  readAt: number;
}

const EXTRAS_KEY = "hoh-tools.events.extras";

const loadExtras = (): boolean => {
  try {
    return globalThis.localStorage?.getItem(EXTRAS_KEY) === "true";
  } catch {
    // Storage blocked: the shops start hidden.
    return false;
  }
};

const saveExtras = (isShown: boolean): void => {
  try {
    globalThis.localStorage?.setItem(EXTRAS_KEY, String(isShown));
  } catch {
    // Storage full or blocked: the choice still holds for this session.
  }
};

const NoEvents = () => (
  <Empty>
    <EmptyHeader>
      <EmptyTitle>No events yet</EmptyTitle>
      <EmptyDescription>
        Open or reload the game in this browser: its events are read when it
        loads.
      </EmptyDescription>
    </EmptyHeader>
  </Empty>
);

const ServerCalendar = ({
  list,
  now,
  reminders,
  server,
}: {
  list: EventList;
  now: number;
  reminders: EventReminders | undefined;
  server: string;
}) => {
  const [showExtras, setShowExtras] = useState(loadExtras);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [jump, setJump] = useState<JumpTarget | null>(null);
  const extrasId = useId();

  const events = useMemo(() => list.events.map(toCalendarEvent), [list]);
  const shown = useMemo(
    () =>
      showExtras ? events : events.filter((event) => event.lane !== "extra"),
    [events, showExtras]
  );
  const selected = events.find((event) => event.id === selectedId);
  const remindedIds = useMemo(
    () =>
      new Set(
        events
          .filter(
            (event) =>
              statusAt(event, now) !== "ended" &&
              (reminders?.of(server, event) ?? null) !== null
          )
          .map((event) => event.id)
      ),
    [events, now, reminders, server]
  );
  const context = useMemo(
    (): RewardContext => ({
      age: list.profile?.age ?? null,
      running: list.events
        .filter((event) => statusAt(event, now) === "running")
        .map((event) => event.definitionId),
      tier: list.profile?.tier ?? null,
    }),
    [list, now]
  );

  const changeExtras = (isShown: boolean): void => {
    setShowExtras(isShown);
    saveExtras(isShown);
    if (!isShown && selected?.lane === "extra") {
      setSelectedId(null);
    }
  };

  const pick = (event: CalendarEvent): void => {
    if (event.lane === "extra") {
      changeExtras(true);
    }
    setSelectedId(event.id);
    setJump({ eventId: event.id });
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <EventCombobox
          className="min-w-56 flex-1 @2xl:max-w-md"
          events={events}
          now={now}
          onPick={pick}
        />
        <span className="flex items-center gap-2">
          <Checkbox
            checked={showExtras}
            id={extrasId}
            onCheckedChange={changeExtras}
          />
          <Label htmlFor={extrasId}>Shops and offers</Label>
        </span>
      </div>
      <EventTimeline
        events={shown}
        jump={jump}
        now={now}
        onSelect={(event) => {
          setSelectedId(event.id === selectedId ? null : event.id);
        }}
        remindedIds={remindedIds}
        selectedId={selectedId}
      />
      {selected !== undefined && (
        <EventDetails
          context={context}
          event={selected}
          now={now}
          onClose={() => {
            setSelectedId(null);
          }}
          reminder={
            reminders !== undefined &&
            statusAt(selected, now) !== "ended" && (
              <ReminderMenu
                choice={reminders.of(server, selected)}
                event={selected}
                now={now}
                onChange={(choice) => {
                  reminders.change(server, selected, choice);
                }}
              />
            )
          }
        />
      )}
    </>
  );
};

/** The game's running and upcoming events on a timeline, with search. */
export const EventCalendar = ({
  lists,
  reminders,
}: {
  /** By server ("zz1"). */
  lists: Readonly<Record<string, EventList>>;
  /** Without them, the calendar offers no reminders. */
  reminders?: EventReminders;
}) => {
  const now = useNow();
  const [chosenServer, setChosenServer] = useState<string | null>(null);
  const servers = Object.keys(lists).toSorted(
    (left, right) => (lists[right]?.readAt ?? 0) - (lists[left]?.readAt ?? 0)
  );
  const server =
    chosenServer !== null && lists[chosenServer] !== undefined
      ? chosenServer
      : servers[0];
  const list = server === undefined ? undefined : lists[server];

  if (server === undefined || list === undefined) {
    return <NoEvents />;
  }
  return (
    <div className="@container flex h-[100cqh] flex-col gap-2 p-3 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {servers.length > 1 && (
          <NativeSelect
            aria-label="Server"
            onChange={(event) => {
              setChosenServer(event.target.value);
            }}
            size="sm"
            value={server}
          >
            {servers.map((name) => (
              <NativeSelectOption key={name} value={name}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <span className="text-muted-foreground">
          Read {timeAgo(list.readAt, now)}. Dates are in your time zone and can
          change.
        </span>
      </div>
      <ServerCalendar
        key={server}
        list={list}
        now={now}
        reminders={reminders}
        server={server}
      />
    </div>
  );
};
