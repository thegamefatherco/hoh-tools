import type {
  BuildingSpot,
  CityEvent,
  LoadedCity,
} from "@hoh-tools/gamedata/proto/city-events";

import type { CapturedGameCity, GameBuilding } from "./game-import.ts";

/** Keeps the cities read from the game current, call by call. */

/** A city read from the game, as the extension stores it. */
export interface StoredGameCity extends CapturedGameCity {
  /** First label of the game host, for example "un0". */
  server: string;
}

/** The last state of each city, by city id ("Capital"). */
export type StoredGameCities = Readonly<Record<string, StoredGameCity>>;

const isSameSpot = (building: GameBuilding, spot: BuildingSpot): boolean =>
  building.x === spot.x && building.y === spot.y && building.rot === spot.rot;

const withBuilding = (
  buildings: readonly GameBuilding[],
  next: BuildingSpot & { id: string }
): readonly GameBuilding[] => {
  if (next.key === "") {
    return buildings;
  }
  const index = buildings.findIndex((building) => building.key === next.key);
  const current = buildings[index];
  if (current === undefined) {
    return [...buildings, next];
  }
  return current.id === next.id && isSameSpot(current, next)
    ? buildings
    : buildings.with(index, next);
};

const withSpots = (
  buildings: readonly GameBuilding[],
  spots: readonly BuildingSpot[]
): readonly GameBuilding[] => {
  const byKey = new Map(spots.map((spot) => [spot.key, spot]));
  let hasMoved = false;
  const moved = buildings.map((building) => {
    const spot = building.key ? byKey.get(building.key) : undefined;
    if (spot === undefined || isSameSpot(building, spot)) {
      return building;
    }
    hasMoved = true;
    return { ...building, rot: spot.rot, x: spot.x, y: spot.y };
  });
  return hasMoved ? moved : buildings;
};

/** The city after a change to one of its parts; the same object when nothing changed. */
const changeCity = (
  city: StoredGameCity,
  event: Exclude<CityEvent, { kind: "city" | "deleted" }>
): StoredGameCity => {
  let { buildings, expansions } = city;
  switch (event.kind) {
    case "building": {
      if (event.gameId === city.gameId) {
        buildings = withBuilding(buildings, event.building);
      }
      break;
    }
    case "moved": {
      buildings = withSpots(buildings, event.spots);
      break;
    }
    case "sold": {
      if (
        event.key !== "" &&
        buildings.some((building) => building.key === event.key)
      ) {
        buildings = buildings.filter((building) => building.key !== event.key);
      }
      break;
    }
    case "expansion": {
      if (
        event.gameId === city.gameId &&
        event.unlocked &&
        !expansions.includes(event.id)
      ) {
        expansions = [...expansions, event.id];
      }
      break;
    }
    default: {
      break;
    }
  }
  return buildings === city.buildings && expansions === city.expansions
    ? city
    : { ...city, buildings, expansions };
};

const loadCity = (
  city: LoadedCity,
  server: string,
  now: number
): StoredGameCity => ({ ...city, capturedAt: now, loadedAt: now, server });

/**
 * The stored cities after a game call. A loaded city replaces the stored one; other changes
 * apply to the city they name, on the same server. Returns `stored` itself when nothing changed.
 */
export const applyCityEvents = (
  stored: StoredGameCities,
  server: string,
  events: readonly CityEvent[],
  now: number
): StoredGameCities => {
  const next = new Map(Object.entries(stored));
  let hasChanged = false;
  for (const event of events) {
    if (event.kind === "city") {
      next.set(event.city.cityId, loadCity(event.city, server, now));
      hasChanged = true;
      continue;
    }
    for (const [cityId, city] of next) {
      if (city.server !== server) {
        continue;
      }
      if (event.kind === "deleted") {
        if (city.gameId === event.gameId) {
          next.delete(cityId);
          hasChanged = true;
        }
        continue;
      }
      const changed = changeCity(city, event);
      if (changed !== city) {
        next.set(cityId, { ...changed, capturedAt: now });
        hasChanged = true;
      }
    }
  }
  return hasChanged ? Object.fromEntries(next) : stored;
};
