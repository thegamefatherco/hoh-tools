import { base64encode } from "@protobuf-ts/runtime";

import { contextMessages, readCalls, readWrapped } from "./equipment-events.ts";
import type { GameCall } from "./equipment-events.ts";
import {
  BuildingDTO,
  MultiMoveBuildingRequest,
  SellBuildingRequest,
  StartConstructionResponse,
} from "./generated/ts/building.ts";
import type { BuildingIdDTO } from "./generated/ts/building.ts";
import { CityDeletedPush, CityDTO, GridAreaDTO } from "./generated/ts/city.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { Timestamp } from "./generated/ts/google/protobuf/timestamp.ts";
import type { ProductionDTO } from "./generated/ts/production.ts";
import type { ProductionType } from "./generated/ts/production_type.ts";

/**
 * City changes of any game response, batched ones included: where buildings stand, which
 * expansions are unlocked, and what is being built or produced.
 */

const BUILDING_PREFIX = "building.Building_";
const CITY_PREFIX = "city.City_";
const EXPANSION_PREFIX = "expansion.Expansion_";
const PRODUCTION_PREFIX = "production.";

const MOVE_PATH = "/game/building/multi-move";
const SELL_PATH = "/game/building/sell";
/** Answers with the area it paid into, which looks unlocked before its construction starts. */
const PARTIAL_PAY_PATH = "/game/city/partial-pay-area";

const MS_PER_SECOND = 1000;

/** Where a building stands. `x`/`y` are the min corner; `rot` 1 swaps width and height. */
export interface BuildingSpot {
  /** The building's own id, the same in every call; "" when the game sent none. */
  key: string;
  rot: number;
  x: number;
  y: number;
}

/** A building as the game placed it. */
export interface CityBuilding extends BuildingSpot {
  /** Its definition, without prefix like the city layout game data. */
  id: string;
}

/** One loaded city, with ids stripped of their prefixes. */
export interface LoadedCity {
  buildings: CityBuilding[];
  /** "Capital", "Mayas_ChichenItza", … */
  cityId: string;
  /** Unlocked expansions, without the ones still being unlocked. */
  expansions: string[];
  /** The player's own id for the city: what later calls name it by. */
  gameId: string;
}

export type TimerKind = "building" | "expansion" | "production";

/** Something that finishes by itself. */
export interface CityTimer {
  /** The building's definition, like `CityBuilding.id`; absent for expansions. */
  buildingId?: string;
  /** The building it belongs to; absent for expansions. */
  buildingKey?: string;
  /** Milliseconds since epoch. */
  endsAt: number;
  id: string;
  kind: TimerKind;
  /** The productions of the queue, without prefix and repeats, in order. */
  products?: string[];
  /** Milliseconds since epoch; absent when the game didn't tell. */
  startsAt?: number;
  /** Whether a building is new or gets its next level. */
  work?: "construction" | "upgrade";
}

/** What a response changes, in the order it happened. */
export type CityEvent =
  /** The whole city, replacing what was known. */
  | { city: LoadedCity; kind: "city"; timers: CityTimer[] }
  /** A building added or changed: its whole new state, with all of its timers. */
  | {
      building: CityBuilding;
      gameId: string;
      kind: "building";
      timers: CityTimer[];
    }
  | { kind: "moved"; spots: BuildingSpot[] }
  | { key: string; kind: "sold" }
  /** An expansion that is unlocked, or being unlocked. */
  | {
      gameId: string;
      id: string;
      kind: "expansion";
      timers: CityTimer[];
      unlocked: boolean;
    }
  | { gameId: string; kind: "deleted" };

const strip = (id: string, prefix: string): string =>
  id.startsWith(prefix) ? id.slice(prefix.length) : id;

const keyOf = (id: BuildingIdDTO | undefined): string =>
  id?.id === undefined ? "" : base64encode(id.id.bytes);

const toBuilding = (building: BuildingDTO): CityBuilding => ({
  id: strip(building.definition_id, BUILDING_PREFIX),
  key: keyOf(building.id),
  rot: building.rotation,
  x: building.x,
  y: building.y,
});

const millis = (timestamp: Timestamp): number =>
  Timestamp.toDate(timestamp).getTime();

/** When a construction or upgrade runs, or null when it doesn't. */
const spanOf = (
  work:
    | { complete_at?: Timestamp; completed: boolean; started_at?: Timestamp }
    | undefined
): Pick<CityTimer, "endsAt" | "startsAt"> | null =>
  work?.complete_at === undefined || work.completed
    ? null
    : {
        endsAt: millis(work.complete_at),
        ...(work.started_at !== undefined && {
          startsAt: millis(work.started_at),
        }),
      };

/**
 * When each of a building's production queues is fully done. Queued items run one after the other,
 * so the waiting ones add to the end of the running one. A production without a queue, like a
 * farm's, is one item that ends when the building is full.
 */
const productionTimers = (
  { buildingId, buildingKey }: { buildingId: string; buildingKey: string },
  productions: readonly ProductionDTO[]
): CityTimer[] => {
  // What a building makes by itself runs next to its workers' queue.
  const queues = new Map<
    ProductionType,
    {
      products: Set<string>;
      runningEnd: number | null;
      startsAt: number;
      waitingMs: number;
    }
  >();
  for (const production of productions) {
    if (production.is_complete) {
      continue;
    }
    const { duration, is_started, production_type, started_at } = production;
    const queue = queues.get(production_type) ?? {
      products: new Set<string>(),
      runningEnd: null,
      startsAt: Number.POSITIVE_INFINITY,
      waitingMs: 0,
    };
    queue.products.add(strip(production.definition_id, PRODUCTION_PREFIX));
    const durationMs = duration * MS_PER_SECOND;
    if (is_started && started_at !== undefined) {
      // One building can make several goods at once; the player collects them together.
      const startsAt = millis(started_at);
      queue.runningEnd = Math.max(queue.runningEnd ?? 0, startsAt + durationMs);
      queue.startsAt = Math.min(queue.startsAt, startsAt);
    } else {
      queue.waitingMs += durationMs;
    }
    queues.set(production_type, queue);
  }
  return [...queues].flatMap(
    ([type, { products, runningEnd, startsAt, waitingMs }]) =>
      // Nothing runs: there is no telling when the waiting ones start.
      runningEnd === null
        ? []
        : [
            {
              buildingId,
              buildingKey,
              endsAt: runningEnd + waitingMs,
              id: `production:${buildingKey}:${type}`,
              kind: "production" as const,
              products: [...products],
              startsAt,
            },
          ]
  );
};

const buildingTimers = (building: BuildingDTO): CityTimer[] => {
  const ids = {
    buildingId: strip(building.definition_id, BUILDING_PREFIX),
    buildingKey: keyOf(building.id),
  };
  const timers: CityTimer[] = [];
  const construction = spanOf(building.construction);
  const span = construction ?? spanOf(building.upgrade);
  if (span !== null) {
    timers.push({
      ...ids,
      ...span,
      id: `building:${ids.buildingKey}`,
      kind: "building",
      work: construction === null ? "upgrade" : "construction",
    });
  }
  timers.push(...productionTimers(ids, building.productions));
  return timers;
};

const expansionIdOf = (area: GridAreaDTO): string =>
  strip(area.expansion_definition_id, EXPANSION_PREFIX);

const areaTimers = (area: GridAreaDTO): CityTimer[] => {
  const span = spanOf(area.construction);
  return span === null
    ? []
    : [
        {
          ...span,
          id: `expansion:${expansionIdOf(area)}`,
          kind: "expansion",
        },
      ];
};

const cityEvent = (city: CityDTO): CityEvent => ({
  city: {
    buildings: city.buildings.map(toBuilding),
    cityId: strip(city.definition_id, CITY_PREFIX),
    expansions: city.grid
      .filter(
        (area) =>
          area.expansion_definition_id !== "" && area.construction === undefined
      )
      .map(expansionIdOf),
    gameId: String(city.id),
  },
  kind: "city",
  timers: [
    ...city.buildings.flatMap(buildingTimers),
    ...city.grid.flatMap(areaTimers),
  ],
});

const buildingEvent = (building: BuildingDTO): CityEvent => ({
  building: toBuilding(building),
  gameId: String(building.city_id),
  kind: "building",
  timers: buildingTimers(building),
});

/** The change a response body or a push describes. */
const toEvent = (any: Any, pathname: string | undefined): CityEvent | null => {
  if (Any.contains(any, CityDTO)) {
    return cityEvent(Any.unpack(any, CityDTO));
  }
  if (Any.contains(any, BuildingDTO)) {
    return buildingEvent(Any.unpack(any, BuildingDTO));
  }
  if (Any.contains(any, StartConstructionResponse)) {
    const { building } = Any.unpack(any, StartConstructionResponse);
    return building === undefined ? null : buildingEvent(building);
  }
  if (Any.contains(any, GridAreaDTO)) {
    const area = Any.unpack(any, GridAreaDTO);
    const unlocked = area.construction === undefined;
    const isUnclear = unlocked && pathname === PARTIAL_PAY_PATH;
    return area.expansion_definition_id === "" || isUnclear
      ? null
      : {
          gameId: String(area.city_id),
          id: expansionIdOf(area),
          kind: "expansion",
          timers: areaTimers(area),
          unlocked,
        };
  }
  if (Any.contains(any, CityDeletedPush)) {
    return {
      gameId: String(Any.unpack(any, CityDeletedPush).city_id),
      kind: "deleted",
    };
  }
  return null;
};

/** Moving and selling answer with nothing, so what they did is read from their request. */
const requestEvents = (pathname: string, request: Uint8Array): CityEvent[] => {
  try {
    if (pathname === MOVE_PATH) {
      const { move_requests } = MultiMoveBuildingRequest.fromBinary(request);
      return [
        {
          kind: "moved",
          spots: move_requests.map((move) => ({
            key: keyOf(move.building_id),
            rot: move.rotation,
            x: move.x,
            y: move.y,
          })),
        },
      ];
    }
    if (pathname === SELL_PATH) {
      const { building_id } = SellBuildingRequest.fromBinary(request);
      return [{ key: keyOf(building_id), kind: "sold" }];
    }
  } catch {
    // Not the request this path should carry: nothing is known to have changed.
  }
  return [];
};

/**
 * The city events of a captured response (base64) and the call it answers. Within a call the
 * request comes first: what the game answers has the last word.
 */
export const readCityEvents = (base64: string, call: GameCall): CityEvent[] => {
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return [];
  }
  const events: CityEvent[] = [];
  for (const { answer, isDone, pathname, request } of readCalls(
    call,
    wrapped
  )) {
    if (isDone && pathname !== undefined && request !== undefined) {
      events.push(...requestEvents(pathname, request));
    }
    const messages = contextMessages(answer?.root_context);
    if (isDone && answer?.response !== undefined) {
      messages.unshift(answer.response);
    }
    for (const any of messages) {
      const event = toEvent(any, pathname);
      if (event !== null) {
        events.push(event);
      }
    }
  }
  return events;
};
