import { collectPushes, readWrapped } from "./equipment-events.ts";
import {
  readEventContext,
  readEventDetails,
  readProfile,
} from "./event-details.ts";
import type {
  EventContext,
  EventDetails,
  RewardProfile,
} from "./event-details.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import { Timestamp } from "./generated/ts/google/protobuf/timestamp.ts";
import {
  InGameEventPush,
  InGameEventStateDTO,
} from "./generated/ts/ingame_event.ts";
import type { InGameEventDTO } from "./generated/ts/ingame_event.ts";
import { GameDesignReference } from "./generated/ts/startup.ts";

/** The in-game events a game response lists: running, prepared and recently ended ones. */

const EVENT_PREFIX = "event.";

/** The game's own state of an event when it was read. */
export type GameEventState =
  | "active"
  | "blocked"
  | "dismissed"
  | "ended"
  | "prepared";

const STATES: Readonly<Record<InGameEventStateDTO, GameEventState>> = {
  [InGameEventStateDTO.BLOCKED]: "blocked",
  [InGameEventStateDTO.PREPARED]: "prepared",
  [InGameEventStateDTO.ACTIVE]: "active",
  [InGameEventStateDTO.ENDED]: "ended",
  [InGameEventStateDTO.DISMISSED]: "dismissed",
};

/** One scheduled event. Plain JSON, so it can be stored. */
export interface GameEvent extends EventDetails {
  /**
   * What the event is made of, as type names ("PvpEventComponentDTO"). A reference to a game
   * design definition is listed as the type it points to ("HarborShopDefinitionDTO").
   */
  components: string[];
  /** "SeasonPass_32", "TreasureHunt", …; repeats when the event runs again. */
  definitionId: string;
  /** Milliseconds since the epoch. */
  endsAt: number;
  id: string;
  startsAt: number;
  state: GameEventState;
}

const typeNameOf = (url: string): string => url.slice(url.lastIndexOf("/") + 1);

const componentType = (component: Any): string =>
  Any.contains(component, GameDesignReference)
    ? typeNameOf(Any.unpack(component, GameDesignReference).dto_type_url)
    : typeNameOf(component.type_url);

const toGameEvent = (
  event: InGameEventDTO,
  context: EventContext
): GameEvent | null => {
  if (event.start === undefined || event.end === undefined) {
    return null;
  }
  const definitionId = event.definition_id || (event.definition?.id ?? "");
  return {
    components: [
      ...new Set((event.definition?.components ?? []).map(componentType)),
    ],
    definitionId: definitionId.startsWith(EVENT_PREFIX)
      ? definitionId.slice(EVENT_PREFIX.length)
      : definitionId,
    endsAt: Timestamp.toDate(event.end).getTime(),
    id: String(event.id),
    startsAt: Timestamp.toDate(event.start).getTime(),
    state: STATES[event.state] ?? "blocked",
    ...readEventDetails(event, context),
  };
};

export interface EventListing {
  events: GameEvent[];
  profile: RewardProfile;
}

/** Every event with dates that a captured response (base64) lists, and who the player is. */
export const readEventListing = (base64: string): EventListing => {
  const wrapped = readWrapped(base64);
  const pushes = wrapped === null ? [] : collectPushes(wrapped);
  const listed = pushes
    .filter((push) => Any.contains(push, InGameEventPush))
    .flatMap((push) => Any.unpack(push, InGameEventPush).events);
  if (listed.length === 0) {
    return { events: [], profile: { age: null, tier: null } };
  }
  const context = readEventContext(pushes);
  return {
    events: listed
      .map((event) => toGameEvent(event, context))
      .filter((event) => event !== null),
    profile: readProfile(listed),
  };
};

/** Every event with dates that a captured response (base64) lists. */
export const readGameEvents = (base64: string): GameEvent[] =>
  readEventListing(base64).events;
