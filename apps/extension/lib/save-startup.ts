import { readStartupCities } from "@hoh-tools/protobufs/startup";
import { ProxyEvent } from "@hoh-tools/proxy/enums";
import { proxyMessageSchema } from "@hoh-tools/proxy/types";

import { asGameCities, GAME_CITIES_KEY } from "./game-cities";
import type { StoredGameCities } from "./game-cities";

/**
 * Saves the cities of a startup response the content script forwarded. Only the loaded cities
 * arrive (the Capital and the current allied city), so the ones read earlier are kept.
 * Runs in the background, so decoding the large response never slows the game page.
 */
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
  const stored: StoredGameCities = {
    ...asGameCities(await storage.getItem(GAME_CITIES_KEY)),
  };
  for (const city of cities) {
    stored[city.cityId] = { ...city, capturedAt, server: parsed.data.server };
  }
  await storage.setItem(GAME_CITIES_KEY, stored);
};
