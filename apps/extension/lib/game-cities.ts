import type { StoredGameCities } from "@hoh-tools/city-layout/game-snapshot";
import { StorageKey } from "@hoh-tools/proxy/enums";

/** The runtime message that carries a captured game response from the content script. */
export const CAPTURE_MESSAGE = "hoh-tools:capture";

export const GAME_CITIES_KEY = `local:${StorageKey.CITY_SNAPSHOTS}` as const;

/** What storage holds, or an empty record when it holds something else. */
export const asGameCities = (value: unknown): StoredGameCities =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as StoredGameCities)
    : {};
