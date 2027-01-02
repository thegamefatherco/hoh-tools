import { alertId, gameServerOf } from "./alert-id";
import { quietUntil } from "./quiet-hours";
import type { AlertSettings } from "./settings";
import type { Alert } from "./show-alert";

/** Alerts that come later: those of the quiet hours, and those the player snoozed. */

export interface WaitingAlert extends Alert {
  /** When a snoozed one comes back; null for one that waits for the end of the quiet hours. */
  until: number | null;
}

export interface AlertQueue {
  /** The latest ones shown, for when the player snoozes one. */
  recent: readonly Alert[];
  waiting: readonly WaitingAlert[];
}

export const EMPTY_ALERT_QUEUE: AlertQueue = { recent: [], waiting: [] };

const MAX_RECENT = 20;
/** A browser that is closed for a week shouldn't store alerts without end. */
const MAX_WAITING = 200;
/** Notifications have room for a few lines. */
const MAX_SUMMARY_LINES = 4;

/** A newer alert with the same id takes the place of the older one. */
const withNewest = <T extends Alert>(
  alerts: readonly T[],
  added: readonly T[],
  max: number
): T[] => {
  const ids = new Set(added.map(({ id }) => id));
  return [...alerts.filter(({ id }) => !ids.has(id)), ...added].slice(-max);
};

/** What to show of new alerts, and the queue with the rest. */
export const sortOut = (
  queue: AlertQueue,
  alerts: readonly Alert[],
  { isPaused, quietHours }: AlertSettings,
  now: number
): { queue: AlertQueue; shown: readonly Alert[] } => {
  if (isPaused || alerts.length === 0) {
    return { queue, shown: [] };
  }
  if (quietUntil(quietHours, now) !== null) {
    const held = alerts.map((alert) => ({ ...alert, until: null }));
    return {
      queue: {
        ...queue,
        waiting: withNewest(queue.waiting, held, MAX_WAITING),
      },
      shown: [],
    };
  }
  return {
    queue: { ...queue, recent: withNewest(queue.recent, alerts, MAX_RECENT) },
    shown: alerts,
  };
};

/** The queue once a shown alert is put off; the same one when nobody knows the alert anymore. */
export const withSnoozed = (
  queue: AlertQueue,
  id: string,
  until: number
): AlertQueue => {
  const alert = queue.recent.find((entry) => entry.id === id);
  return alert === undefined
    ? queue
    : {
        ...queue,
        waiting: withNewest(queue.waiting, [{ ...alert, until }], MAX_WAITING),
      };
};

/** One notification for everything that the quiet hours held back. */
const summaryOf = (alerts: readonly Alert[]): Alert => {
  const lines = alerts.slice(0, MAX_SUMMARY_LINES).map(({ title }) => title);
  const rest = alerts.length - lines.length;
  const servers = alerts.flatMap(({ id }) => gameServerOf(id) ?? []);
  return {
    id: alertId("summary", servers.at(-1) ?? ""),
    message: [...lines, ...(rest > 0 ? [`and ${rest} more`] : [])].join("\n"),
    soundId: alerts.find(({ soundId }) => soundId !== undefined)?.soundId,
    title: `${alerts.length} alerts while it was quiet`,
  };
};

/** Takes what has waited long enough. */
export const takeWaiting = (
  queue: AlertQueue,
  { isPaused, quietHours }: AlertSettings,
  now: number
): { nextAt: number | null; queue: AlertQueue; shown: readonly Alert[] } => {
  const quietEnd = quietUntil(quietHours, now);
  const isOver = ({ until }: WaitingAlert): boolean =>
    until === null ? quietEnd === null : until <= now;
  const over = queue.waiting.filter(isOver);
  // A snoozed alert that comes back in the quiet hours waits for their end with the others.
  const moved = quietEnd === null ? [] : over;
  const waiting = [
    ...queue.waiting.filter((alert) => !isOver(alert)),
    ...moved.map((alert) => ({ ...alert, until: null })),
  ];
  const ready = isPaused || quietEnd !== null ? [] : over;
  const snoozed = ready.filter(({ until }) => until !== null);
  const held = ready.filter(({ until }) => until === null);
  const shown = [
    ...snoozed,
    ...(held.length > 1 ? [summaryOf(held)] : held),
  ].map(({ id, message, soundId, title }): Alert => ({
    id,
    message,
    ...(soundId !== undefined && { soundId }),
    title,
  }));
  const ends = waiting.map(({ until }) => until ?? quietEnd ?? now);
  return {
    nextAt: ends.length === 0 ? null : Math.min(...ends),
    queue:
      over.length === 0
        ? queue
        : { recent: withNewest(queue.recent, shown, MAX_RECENT), waiting },
    shown,
  };
};
