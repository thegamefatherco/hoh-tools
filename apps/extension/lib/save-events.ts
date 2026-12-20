import { readGameEvents } from "@hoh-tools/gamedata/proto/game-events";
import type { GameEvent } from "@hoh-tools/gamedata/proto/game-events";
import { ProxyEvent, StorageKey } from "@hoh-tools/proxy/enums";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

export interface StoredEventList {
  events: GameEvent[];
  /** When the game last listed events, in milliseconds since the epoch. */
  readAt: number;
}

/** The game's events per server ("zz1"), as the event calendar reads them. */
export type StoredEvents = Record<string, StoredEventList>;

export const GAME_EVENTS_KEY = `local:${StorageKey.GAME_EVENTS}` as const;

/** What storage holds, or an empty record when it holds something else. */
export const asStoredEvents = (value: unknown): StoredEvents =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as StoredEvents)
    : {};

const update = async (
  previous: Promise<void>,
  server: string,
  events: readonly GameEvent[],
  isFullList: boolean
): Promise<void> => {
  try {
    await previous;
  } catch {
    // The previous update failed on its own; this one goes ahead.
  }
  const stored = asStoredEvents(await storage.getItem(GAME_EVENTS_KEY));
  const known = isFullList ? [] : (stored[server]?.events ?? []);
  const byId = new Map([...known, ...events].map((event) => [event.id, event]));
  await storage.setItem(GAME_EVENTS_KEY, {
    ...stored,
    [server]: { events: [...byId.values()], readAt: Date.now() },
  });
};

// Game calls arrive in bursts; updates are chained so none is lost.
let pending: Promise<void> = Promise.resolve();

/** Startup lists every event; other calls may carry only some, which update the stored ones. */
export const saveEvents = async (payload: unknown): Promise<void> => {
  const parsed = proxyMessageSchema.safeParse(payload);
  if (!parsed.success) {
    return;
  }
  const events = readGameEvents(parsed.data.response);
  if (events.length === 0) {
    return;
  }
  const write = update(
    pending,
    parsed.data.server,
    events,
    parsed.data.event === ProxyEvent.STARTUP
  );
  pending = write;
  await write;
};
