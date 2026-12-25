import { collectPushes, readWrapped } from "./equipment-events.ts";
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
export interface GameEvent {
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

const toGameEvent = (event: InGameEventDTO): GameEvent | null => {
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
  };
};

/** Every event with dates that a captured response (base64) lists. */
export const readGameEvents = (base64: string): GameEvent[] => {
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return [];
  }
  return collectPushes(wrapped)
    .filter((push) => Any.contains(push, InGameEventPush))
    .flatMap((push) => Any.unpack(push, InGameEventPush).events)
    .map(toGameEvent)
    .filter((event) => event !== null);
};
