import { applyCityEvents } from "@hoh-tools/city-layout/game-snapshot";
import { readCityEvents } from "@hoh-tools/gamedata/proto/city-events";
import type { CityEvent } from "@hoh-tools/gamedata/proto/city-events";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

import { asGameCities, GAME_CITIES_KEY } from "./game-cities";

const update = async (
  previous: Promise<void>,
  server: string,
  events: readonly CityEvent[],
  capturedAt: number
): Promise<void> => {
  try {
    await previous;
  } catch {
    // The previous update failed on its own; this one goes ahead.
  }
  const stored = asGameCities(await storage.getItem(GAME_CITIES_KEY));
  const next = applyCityEvents(stored, server, events, capturedAt);
  if (next !== stored) {
    await storage.setItem(GAME_CITIES_KEY, next);
  }
};

// Game calls arrive in bursts; updates are chained so none is lost.
let pending: Promise<void> = Promise.resolve();

/** A game load replaces the stored cities it carries; every other call's changes update them. */
export const saveCities = async (payload: unknown): Promise<void> => {
  const parsed = proxyMessageSchema.safeParse(payload);
  if (!parsed.success) {
    return;
  }
  const { pathname, request, response, server } = parsed.data;
  const events = readCityEvents(response, { pathname, request });
  if (events.length === 0) {
    return;
  }
  const write = update(pending, server, events, Date.now());
  pending = write;
  await write;
};
