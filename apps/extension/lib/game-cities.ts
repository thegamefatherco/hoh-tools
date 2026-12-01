import type { CapturedGameCity } from "@hoh-tools/city-layout/game-import";
import { StorageKey } from "@hoh-tools/proxy/enums";

/** A city read from the game, as kept in `browser.storage.local`. */
export interface StoredGameCity extends CapturedGameCity {
  /** First label of the game host, for example "un0". */
  server: string;
}

export type StoredGameCities = Record<string, StoredGameCity>;

/** The runtime message that carries a captured game response from the content script. */
export const CAPTURE_MESSAGE = "hoh-tools:capture";

export const GAME_CITIES_KEY = `local:${StorageKey.CITY_SNAPSHOTS}` as const;

/** What storage holds, or an empty record when it holds something else. */
export const asGameCities = (value: unknown): StoredGameCities =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as StoredGameCities)
    : {};
