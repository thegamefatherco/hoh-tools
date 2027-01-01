import type {
  CityEvent,
  CityTimer,
  TimerKind,
} from "@hoh-tools/gamedata/proto/city-events";

import type { LeadTimes } from "./settings";

/** What is being built and produced on one server, and what of it is due for an alert. */

export interface QueueTimer extends CityTimer {
  /** The player's own id for the city it runs in. */
  gameId: string;
}

export interface QueueState {
  /** City ids ("Capital") by the player's own id: most calls only carry the latter. */
  cities: Readonly<Record<string, string>>;
  /** Ends of the timers that were reported before they ended, so nobody hears of them twice. */
  reported: Readonly<Record<string, number>>;
  timers: readonly QueueTimer[];
}

export const EMPTY_QUEUE_STATE: QueueState = {
  cities: {},
  reported: {},
  timers: [],
};

/** Everything of one kind that finished in one city: one notification. */
export interface DueGroup {
  /** Undefined when the city hasn't loaded since the extension was installed. */
  cityId: string | undefined;
  gameId: string;
  items: QueueTimer[];
  kind: TimerKind;
}

/** The alert waits this long after an end, for others that end right behind it. */
const SETTLE_MS = 5000;
/** Timers ending this soon are reported along, so one batch makes one notification. */
const WINDOW_MS = 30_000;

const NO_LEAD: LeadTimes = { building: 0, expansion: 0, production: 0 };

const reportKey = ({ gameId, id }: { gameId: string; id: string }): string =>
  `${gameId}|${id}`;

const endedLater = (
  reported: QueueState["reported"],
  now: number
): QueueState["reported"] =>
  Object.fromEntries(
    Object.entries(reported).filter(([, endsAt]) => endsAt > now)
  );

const isReported = (
  reported: QueueState["reported"],
  timer: QueueTimer
): boolean => reported[reportKey(timer)] === timer.endsAt;

/** The state without what was reported early and has ended since; the same object when nothing has. */
const withoutDone = (state: QueueState, now: number): QueueState => {
  const reported = endedLater(state.reported, now);
  const timers = state.timers.filter(
    (timer) => timer.endsAt > now || !isReported(state.reported, timer)
  );
  const isSame =
    timers.length === state.timers.length &&
    Object.keys(reported).length === Object.keys(state.reported).length;
  return isSame ? state : { ...state, reported, timers };
};

/** When a timer should alert. One that is over within the lead time alerts at its end. */
const alertAt = (
  { endsAt, kind, startsAt }: QueueTimer,
  leads: LeadTimes
): number => {
  const isShort = startsAt !== undefined && endsAt - startsAt <= leads[kind];
  return isShort ? endsAt : endsAt - leads[kind];
};

const applyEvent = (
  state: QueueState,
  event: CityEvent,
  now: number
): QueueState => {
  /** The timers left after `isReplaced` ones make room for a city's current ones. */
  const replace = (
    gameId: string,
    timers: readonly CityTimer[],
    isReplaced: (timer: QueueTimer) => boolean
  ): readonly QueueTimer[] => [
    ...state.timers.filter(
      (timer) => timer.gameId !== gameId || !isReplaced(timer)
    ),
    ...timers
      .map((timer): QueueTimer => ({ ...timer, gameId }))
      .filter((timer) => timer.endsAt > now),
  ];

  switch (event.kind) {
    case "city": {
      const { cityId, gameId } = event.city;
      const running = new Set(
        event.timers.filter(({ endsAt }) => endsAt > now).map(({ id }) => id)
      );
      return {
        ...state,
        cities: { ...state.cities, [gameId]: cityId },
        // A load leaves out what has ended, so that stays until the alert check takes it, unless
        // the same queue runs again. Other events show what the player did, such as collecting.
        timers: replace(
          gameId,
          event.timers,
          ({ endsAt, id }) => endsAt > now || running.has(id)
        ),
      };
    }
    case "building": {
      const { key } = event.building;
      return {
        ...state,
        timers: replace(
          event.gameId,
          event.timers,
          (timer) => timer.buildingKey === key
        ),
      };
    }
    case "expansion": {
      const id = `expansion:${event.id}`;
      return {
        ...state,
        timers: replace(event.gameId, event.timers, (timer) => timer.id === id),
      };
    }
    case "sold": {
      return {
        ...state,
        timers: state.timers.filter((timer) => timer.buildingKey !== event.key),
      };
    }
    case "deleted": {
      return {
        ...state,
        cities: Object.fromEntries(
          Object.entries(state.cities).filter(([id]) => id !== event.gameId)
        ),
        timers: state.timers.filter((timer) => timer.gameId !== event.gameId),
      };
    }
    default: {
      return state;
    }
  }
};

/** The timers after a game call; the same object when it changed none, so nothing is saved. */
export const applyQueueEvents = (
  state: QueueState,
  events: readonly CityEvent[],
  now: number
): QueueState => {
  let next = withoutDone(state, now);
  for (const event of events) {
    next = applyEvent(next, event, now);
  }
  return next;
};

/** When to look for due timers next, or null when nothing is left to report. */
export const nextCheckAt = (
  { reported, timers }: QueueState,
  leads: LeadTimes = NO_LEAD
): number | null => {
  let earliest = Number.POSITIVE_INFINITY;
  for (const timer of timers) {
    if (!isReported(reported, timer)) {
      earliest = Math.min(earliest, alertAt(timer, leads));
    }
  }
  return earliest === Number.POSITIVE_INFINITY ? null : earliest + SETTLE_MS;
};

/**
 * Takes what is due, grouped by city and kind. Each group waits for its own first timer to settle
 * before taking timers in the early reporting window. Timers that still run stay, as reported.
 */
export const takeDue = (
  state: QueueState,
  now: number,
  leads: LeadTimes = NO_LEAD
): { due: DueGroup[]; state: QueueState } => {
  const checkAt = nextCheckAt(state, leads);
  if (checkAt === null || checkAt > now) {
    return { due: [], state };
  }
  const current = withoutDone(state, now);
  const groupKey = ({ gameId, kind }: QueueTimer): string =>
    `${gameId}|${kind}`;
  const settled = new Set(
    current.timers
      .filter(
        (timer) =>
          !isReported(current.reported, timer) &&
          alertAt(timer, leads) + SETTLE_MS <= now
      )
      .map(groupKey)
  );
  const groups = new Map<string, DueGroup>();
  const reported: Record<string, number> = { ...current.reported };
  const timers: QueueTimer[] = [];
  for (const timer of current.timers) {
    const key = groupKey(timer);
    const isDue =
      settled.has(key) &&
      !isReported(current.reported, timer) &&
      alertAt(timer, leads) <= now + WINDOW_MS;
    if (!isDue || timer.endsAt > now) {
      timers.push(timer);
    }
    if (!isDue) {
      continue;
    }
    if (timer.endsAt > now) {
      reported[reportKey(timer)] = timer.endsAt;
    }
    const { gameId, kind } = timer;
    const group = groups.get(key) ?? {
      cityId: current.cities[gameId],
      gameId,
      items: [],
      kind,
    };
    group.items.push(timer);
    groups.set(key, group);
  }
  return { due: [...groups.values()], state: { ...current, reported, timers } };
};
