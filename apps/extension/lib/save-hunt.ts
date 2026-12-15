import { readHuntProgress } from "@hoh-tools/protobufs/hunt-events";
import type { HuntProgress } from "@hoh-tools/protobufs/hunt-events";
import { StorageKey } from "@hoh-tools/proxy/enums";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

export type StoredHunt = HuntProgress & { readAt: number };

/** Treasure Hunts per server ("zz1"): the running one, and the next once the game lists it. */
export type StoredHunts = Record<string, StoredHunt[]>;

export const GAME_HUNTS_KEY = `local:${StorageKey.HUNT_PROGRESS}` as const;

/** What storage holds, or an empty record when it holds something else. */
export const asStoredHunts = (value: unknown): StoredHunts =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as StoredHunts)
    : {};

const update = async (
  previous: Promise<void>,
  server: string,
  hunts: readonly HuntProgress[]
): Promise<void> => {
  try {
    await previous;
  } catch {
    // The previous update failed on its own; this one goes ahead.
  }
  const now = Date.now();
  const stored = asStoredHunts(await storage.getItem(GAME_HUNTS_KEY));
  const read = new Set(hunts.map((hunt) => hunt.eventId));
  const kept = (stored[server] ?? []).filter(
    (hunt) => !read.has(hunt.eventId) && hunt.endsAt > now
  );
  const current = hunts
    .filter((hunt) => hunt.endsAt > now)
    .map((hunt): StoredHunt => ({ ...hunt, readAt: now }));
  await storage.setItem(GAME_HUNTS_KEY, {
    ...stored,
    [server]: [...kept, ...current],
  });
};

// Game calls arrive in bursts; updates are chained so none is lost.
let pending: Promise<void> = Promise.resolve();

/**
 * Keeps the Treasure Hunt progress current from any captured game response that carries it, as
 * startup does. Runs in the background.
 */
export const saveHunt = async (payload: unknown): Promise<void> => {
  const parsed = proxyMessageSchema.safeParse(payload);
  if (!parsed.success) {
    return;
  }
  const hunts = readHuntProgress(parsed.data.response);
  if (hunts.length === 0) {
    return;
  }
  const write = update(pending, parsed.data.server, hunts);
  pending = write;
  await write;
};
