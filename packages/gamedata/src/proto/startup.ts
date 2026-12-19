import { base64decode } from "@protobuf-ts/runtime";
import type { IMessageType } from "@protobuf-ts/runtime";

import { CityDTO } from "./generated/ts/city.ts";
import { WrappedResponse } from "./generated/ts/communication.ts";
import type { PushContextDTO } from "./generated/ts/communication.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";

/**
 * Reads the game's `/game/startup` response. Browser-safe: it only needs the generated
 * message types, not the descriptor set.
 */

const BUILDING_PREFIX = "building.Building_";
const CITY_PREFIX = "city.City_";
const EXPANSION_PREFIX = "expansion.Expansion_";

/** A building as the game placed it. `x`/`y` are the min corner; `rot` 1 swaps width and height. */
export interface StartupBuilding {
  id: string;
  rot: number;
  x: number;
  y: number;
}

/** One loaded city, with ids stripped of their prefixes like the city layout game data. */
export interface StartupCity {
  buildings: StartupBuilding[];
  /** "Capital", "Mayas_ChichenItza", … */
  cityId: string;
  /** Unlocked expansions, without the ones still being unlocked. */
  expansions: string[];
}

const strip = (id: string, prefix: string): string =>
  id.startsWith(prefix) ? id.slice(prefix.length) : id;

/** Decodes a wrapped response; throws when it has no root context (an error response). */
export const unwrapResponse = (
  bytes: Uint8Array
): { response: Any | undefined; rootContext: PushContextDTO } => {
  const wrapped = WrappedResponse.fromBinary(bytes, { readUnknownField: true });
  if (wrapped.root_context === undefined) {
    throw new Error(
      `The response has no root context${wrapped.error_message ? `: ${wrapped.error_message}` : ""}`
    );
  }
  return { response: wrapped.response, rootContext: wrapped.root_context };
};

/** Unpacks every message of a type, optionally filtered. Other messages stay packed. */
export const getMessages = <T extends object>(
  messages: readonly Any[],
  type: IMessageType<T>,
  filter?: (message: T) => boolean
): T[] => {
  const found: T[] = [];
  for (const any of messages) {
    if (Any.contains(any, type)) {
      const message = Any.unpack(any, type);
      if (!filter || filter(message)) {
        found.push(message);
      }
    }
  }
  return found;
};

const toStartupCity = (city: CityDTO): StartupCity => ({
  buildings: city.buildings.map((building) => ({
    id: strip(building.definition_id, BUILDING_PREFIX),
    rot: building.rotation,
    x: building.x,
    y: building.y,
  })),
  cityId: strip(city.definition_id, CITY_PREFIX),
  expansions: city.grid
    .filter(
      (area) =>
        area.expansion_definition_id !== "" && area.construction === undefined
    )
    .map((area) => strip(area.expansion_definition_id, EXPANSION_PREFIX)),
});

/** The cities of a startup response, given as the base64 the proxy captured. */
export const readStartupCities = (base64: string): StartupCity[] => {
  const { rootContext } = unwrapResponse(base64decode(base64));
  return getMessages(rootContext.messages, CityDTO).map(toStartupCity);
};
