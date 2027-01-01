import type { RewardProfile } from "@hoh-tools/gamedata/proto/event-details";
import { readEventListing } from "@hoh-tools/gamedata/proto/game-events";
import type {
  EventListing,
  GameEvent,
} from "@hoh-tools/gamedata/proto/game-events";
import { ProxyEvent, StorageKey } from "@hoh-tools/proxy/enums";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

export interface StoredEventList {
  events: GameEvent[];
  /** What decides the player's rewards; absent in lists stored before it was read. */
  profile?: RewardProfile;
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

/**
 * Keeps what a list without the player's inventory or the portals' promotions doesn't tell: only
 * some responses carry them.
 */
const withKnownDetails = (
  event: GameEvent,
  known: GameEvent | undefined
): GameEvent => ({
  ...event,
  ...(event.milestones !== undefined && {
    milestones: event.milestones.map((track) => ({
      ...track,
      progress:
        track.progress ??
        known?.milestones?.find(({ id }) => id === track.id)?.progress ??
        null,
    })),
  }),
  ...(event.promotions !== undefined && {
    promotions: event.promotions.map((promotion) =>
      promotion.isActive
        ? promotion
        : (known?.promotions?.find(({ id }) => id === promotion.id) ??
          promotion)
    ),
  }),
});

/** The stored list after a response that lists all events, or some. */
export const mergeEvents = (
  stored: StoredEventList | undefined,
  { events, profile }: EventListing,
  isFullList: boolean,
  readAt: number
): StoredEventList => {
  const known = new Map(stored?.events.map((event) => [event.id, event]));
  const byId = new Map(isFullList ? [] : known);
  for (const event of events) {
    byId.set(
      event.id,
      isFullList ? event : withKnownDetails(event, known.get(event.id))
    );
  }
  return {
    events: [...byId.values()],
    profile: {
      age: profile.age ?? stored?.profile?.age ?? null,
      tier: profile.tier ?? stored?.profile?.tier ?? null,
    },
    readAt,
  };
};

const update = async (
  previous: Promise<void>,
  server: string,
  listing: EventListing,
  isFullList: boolean
): Promise<void> => {
  try {
    await previous;
  } catch {
    // The previous update failed on its own; this one goes ahead.
  }
  const stored = asStoredEvents(await storage.getItem(GAME_EVENTS_KEY));
  await storage.setItem(GAME_EVENTS_KEY, {
    ...stored,
    [server]: mergeEvents(stored[server], listing, isFullList, Date.now()),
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
  const listing = readEventListing(parsed.data.response);
  if (listing.events.length === 0) {
    return;
  }
  const write = update(
    pending,
    parsed.data.server,
    listing,
    parsed.data.event === ProxyEvent.STARTUP
  );
  pending = write;
  await write;
};
