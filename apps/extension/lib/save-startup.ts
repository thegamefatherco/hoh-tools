import { readStartupCities } from "@hoh-tools/protobufs/startup";
import type { StartupCity } from "@hoh-tools/protobufs/startup";
import { ProxyEvent } from "@hoh-tools/proxy/enums";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

import { asGameCities, GAME_CITIES_KEY } from "./game-cities";
import type { StoredGameCities } from "./game-cities";

const update = async (
  previous: Promise<void>,
  server: string,
  cities: readonly StartupCity[],
  capturedAt: number
): Promise<void> => {
  try {
    await previous;
  } catch {
    // The previous update failed on its own; this one goes ahead.
  }
  const stored: StoredGameCities = {
    ...asGameCities(await storage.getItem(GAME_CITIES_KEY)),
  };
  for (const city of cities) {
    stored[city.cityId] = { ...city, capturedAt, server };
  }
  await storage.setItem(GAME_CITIES_KEY, stored);
};

// Startups can arrive close together (two tabs, reloads); updates are chained so none is lost.
let pending: Promise<void> = Promise.resolve();

/** Startup only carries the loaded cities, so the ones read earlier are kept. */
export const saveStartupCities = async (payload: unknown): Promise<void> => {
  const parsed = proxyMessageSchema.safeParse(payload);
  if (!parsed.success || parsed.data.event !== ProxyEvent.STARTUP) {
    return;
  }
  const capturedAt = Date.now();
  const cities = readStartupCities(parsed.data.response);
  if (cities.length === 0) {
    return;
  }
  const write = update(pending, parsed.data.server, cities, capturedAt);
  pending = write;
  await write;
};
