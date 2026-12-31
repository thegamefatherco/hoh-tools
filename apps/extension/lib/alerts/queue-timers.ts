import type {
  CityEvent,
  CityTimer,
  TimerKind,
} from "@hoh-tools/gamedata/proto/city-events";

/** What is being built and produced on one server, and what of it is due for an alert. */

export interface QueueTimer extends CityTimer {
  /** The player's own id for the city it runs in. */
  gameId: string;
}

export interface QueueState {
  /** City ids ("Capital") by the player's own id: most calls only carry the latter. */
  cities: Readonly<Record<string, string>>;
  /** Timers reported a little before their end, so a game load doesn't add them again. */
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
  count: number;
  gameId: string;
  kind: TimerKind;
}

/** The alert waits this long after an end, for others that end right behind it. */
const SETTLE_MS = 5000;
/** Timers ending this soon are reported along, so one batch makes one notification. */
const WINDOW_MS = 30_000;

const reportKey = ({ gameId, id }: { gameId: string; id: string }): string =>
  `${gameId}|${id}`;

const endedLater = (
  reported: QueueState["reported"],
  now: number
): QueueState["reported"] =>
  Object.fromEntries(
    Object.entries(reported).filter(([, endsAt]) => endsAt > now)
  );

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
      .filter(
        (timer) =>
          timer.endsAt > now &&
          state.reported[reportKey(timer)] !== timer.endsAt
      ),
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

/** The timers after a game call. */
export const applyQueueEvents = (
  state: QueueState,
  events: readonly CityEvent[],
  now: number
): QueueState => {
  let next: QueueState = {
    ...state,
    reported: endedLater(state.reported, now),
  };
  for (const event of events) {
    next = applyEvent(next, event, now);
  }
  return next;
};

/** When to look for due timers next, or null when nothing runs. */
export const nextCheckAt = ({ timers }: QueueState): number | null => {
  let earliest = Number.POSITIVE_INFINITY;
  for (const { endsAt } of timers) {
    earliest = Math.min(earliest, endsAt);
  }
  return timers.length === 0 ? null : earliest + SETTLE_MS;
};

/**
 * Takes the finished timers out, grouped by city and kind. Each group waits for its own first
 * timer to settle before taking timers in the early reporting window.
 */
export const takeDue = (
  state: QueueState,
  now: number
): { due: DueGroup[]; state: QueueState } => {
  const checkAt = nextCheckAt(state);
  if (checkAt === null || checkAt > now) {
    return { due: [], state };
  }
  const groupKey = ({ gameId, kind }: QueueTimer): string =>
    `${gameId}|${kind}`;
  const settled = new Set(
    state.timers.filter(({ endsAt }) => endsAt + SETTLE_MS <= now).map(groupKey)
  );
  const groups = new Map<string, DueGroup>();
  const reported: Record<string, number> = {
    ...endedLater(state.reported, now),
  };
  const timers: QueueTimer[] = [];
  for (const timer of state.timers) {
    const key = groupKey(timer);
    if (!settled.has(key) || timer.endsAt > now + WINDOW_MS) {
      timers.push(timer);
      continue;
    }
    if (timer.endsAt > now) {
      reported[reportKey(timer)] = timer.endsAt;
    }
    const { gameId, kind } = timer;
    const group = groups.get(key) ?? {
      cityId: state.cities[gameId],
      count: 0,
      gameId,
      kind,
    };
    groups.set(key, { ...group, count: group.count + 1 });
  }
  return { due: [...groups.values()], state: { ...state, reported, timers } };
};
