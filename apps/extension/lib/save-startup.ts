import { readStartupCities } from "@hoh-tools/gamedata/proto/startup";
import type { StartupCity } from "@hoh-tools/gamedata/proto/startup";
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

// Startups and wakeups can arrive close together (two tabs, reloads); updates are chained so none is lost.
let pending: Promise<void> = Promise.resolve();

/** Responses that can carry the loaded cities. */
const CITY_EVENTS: ReadonlySet<ProxyEvent> = new Set([
  ProxyEvent.STARTUP,
  ProxyEvent.WAKEUP,
]);

/** A wakeup without a root context carries no cities; a startup without one is an error. */
const readCities = (event: ProxyEvent, response: string): StartupCity[] => {
  if (event === ProxyEvent.STARTUP) {
    return readStartupCities(response);
  }
  try {
    return readStartupCities(response);
  } catch {
    return [];
  }
};

/** Startup and wakeup only carry the loaded cities, so the ones read earlier are kept. */
export const saveStartupCities = async (payload: unknown): Promise<void> => {
  const parsed = proxyMessageSchema.safeParse(payload);
  if (!(parsed.success && CITY_EVENTS.has(parsed.data.event))) {
    return;
  }
  const capturedAt = Date.now();
  const cities = readCities(parsed.data.event, parsed.data.response);
  if (cities.length === 0) {
    return;
  }
  const write = update(pending, parsed.data.server, cities, capturedAt);
  pending = write;
  await write;
};
