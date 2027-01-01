import type {
  CityTimer,
  TimerKind,
} from "@hoh-tools/gamedata/proto/city-events";

import { cityNameOf, timerName } from "./alert-text";
import type { QueueState, QueueTimer } from "./queue-timers";
import { ALERT_KINDS } from "./settings";

/** What runs in each city, with alike things that end together as one row. */

export interface ProgressRow {
  count: number;
  /** When the last of them ends. */
  endsAt: number;
  key: string;
  name: string;
  /** When the first of them started; null when the game didn't tell. */
  startsAt: number | null;
  work: CityTimer["work"];
}

export interface ProgressSection {
  kind: TimerKind;
  rows: ProgressRow[];
}

export interface CityProgress {
  gameId: string;
  name: string;
  sections: ProgressSection[];
  server: string;
}

/** Buildings that are collected together also end about together. */
const TOGETHER_MS = 60_000;
const PERCENT = 100;
/** For what has no name of its own. */
const FALLBACK_NAMES: Readonly<Record<TimerKind, string>> = {
  building: "Building",
  expansion: "Expansion",
  production: "Production",
};

const rowsOf = (timers: readonly QueueTimer[]): ProgressRow[] => {
  const rows: ProgressRow[] = [];
  /** The newest row of each name, and the end it began with. */
  const open = new Map<string, { firstEnd: number; row: ProgressRow }>();
  const sorted = timers.toSorted((left, right) => left.endsAt - right.endsAt);
  for (const timer of sorted) {
    const { endsAt, id, kind, startsAt = null, work } = timer;
    const name = timerName(timer) ?? FALLBACK_NAMES[kind];
    const alike = `${name}|${work ?? ""}`;
    const current = open.get(alike);
    if (current !== undefined && endsAt - current.firstEnd <= TOGETHER_MS) {
      const { row } = current;
      row.count += 1;
      row.endsAt = endsAt;
      row.startsAt =
        row.startsAt === null || startsAt === null
          ? null
          : Math.min(row.startsAt, startsAt);
      continue;
    }
    const row = { count: 1, endsAt, key: id, name, startsAt, work };
    rows.push(row);
    open.set(alike, { firstEnd: endsAt, row });
  }
  return rows;
};

export const cityProgress = (
  servers: Readonly<Record<string, QueueState>>
): CityProgress[] =>
  Object.entries(servers).flatMap(([server, { cities, timers }]) =>
    [...new Set(timers.map(({ gameId }) => gameId))].map((gameId) => {
      const own = timers.filter((timer) => timer.gameId === gameId);
      return {
        gameId,
        name: cityNameOf(cities[gameId]),
        sections: ALERT_KINDS.map((kind) => ({
          kind,
          rows: rowsOf(own.filter((timer) => timer.kind === kind)),
        })).filter(({ rows }) => rows.length > 0),
        server,
      };
    })
  );

/** How far a row is, in percent; null when its start is unknown. */
export const percentOf = (
  { endsAt, startsAt }: Pick<ProgressRow, "endsAt" | "startsAt">,
  now: number
): number | null => {
  if (startsAt === null || endsAt <= startsAt) {
    return null;
  }
  const done = ((now - startsAt) / (endsAt - startsAt)) * PERCENT;
  return Math.min(PERCENT, Math.max(0, done));
};
