import { base64decode } from "@protobuf-ts/runtime";

import {
  BatchRequest,
  BatchResponse,
  WrappedResponse,
} from "./generated/ts/communication.ts";
import type { PushContextDTO } from "./generated/ts/communication.ts";
import {
  EquipmentPush,
  EquipmentRemovedPush,
} from "./generated/ts/equipment.ts";
import type { EquipmentDTO } from "./generated/ts/equipment.ts";
import { Any } from "./generated/ts/google/protobuf/any.ts";
import {
  HeroPush,
  HeroUnlockedPush,
  HeroUpdatedPush,
} from "./generated/ts/hero.ts";
import type { HeroDTO } from "./generated/ts/hero.ts";
import {
  PinnedItemType,
  PinPush,
  TogglePinnedRequest,
} from "./generated/ts/pin.ts";

/** Equipment and hero pushes of any game response, batched responses included. */

/** What a response changes, in the order the game sent it. */
export type EquipmentEvent =
  /** Startup (and resyncs): every unlocked hero and every item, replacing what was known. */
  | { heroes: HeroDTO[]; items: EquipmentDTO[]; kind: "full" }
  /** Items created or changed: their whole new state. */
  | { items: EquipmentDTO[]; kind: "items" }
  /** Items sold. */
  | { ids: string[]; kind: "removed" }
  /** A hero unlocked or changed. */
  | { hero: HeroDTO; kind: "hero" }
  /** Every locked item, replacing what was known. */
  | { ids: string[]; kind: "locks" }
  /** One item locked or unlocked. */
  | { id: string; kind: "lock"; locked: boolean };

/** The call a response answers: locking answers with nothing, so its request matters. */
export interface GameCall {
  pathname: string;
  /** The request body, base64. */
  request?: string;
}

const HTTP_OK = 200;
const STARTUP_PATH = "/game/startup";
const BATCH_PATH = "/game/batch";
export const TOGGLE_PIN_PATH = "/game/pin/toggle";

const contextMessages = (context: PushContextDTO | undefined): Any[] =>
  context === undefined
    ? []
    : [
        ...context.messages,
        ...context.child_context.flatMap((child) => contextMessages(child)),
      ];

/** Every push of a wrapped response, nested batch responses first, in order. */
export const collectPushes = (wrapped: WrappedResponse): Any[] => {
  const nested: Any[] = [];
  if (
    wrapped.response !== undefined &&
    Any.contains(wrapped.response, BatchResponse)
  ) {
    const batch = Any.unpack(wrapped.response, BatchResponse);
    for (const { response } of batch.responses) {
      if (response !== undefined) {
        nested.push(...collectPushes(response));
      }
    }
  }
  return [...nested, ...contextMessages(wrapped.root_context)];
};

/** The wrapped response of a captured body, or null when it isn't one. */
export const readWrapped = (base64: string): WrappedResponse | null => {
  try {
    return WrappedResponse.fromBinary(base64decode(base64));
  } catch {
    return null;
  }
};

const typeNameOf = (any: Any): string =>
  any.type_url.slice(any.type_url.lastIndexOf("/") + 1);

/** The push type names of a captured response ("EquipmentPush", …), for the debug log. */
export const listPushTypes = (base64: string): string[] => {
  const wrapped = readWrapped(base64);
  return wrapped === null ? [] : collectPushes(wrapped).map(typeNameOf);
};

const toEvent = (any: Any): EquipmentEvent | null => {
  if (Any.contains(any, EquipmentPush)) {
    return { items: Any.unpack(any, EquipmentPush).equipments, kind: "items" };
  }
  if (Any.contains(any, EquipmentRemovedPush)) {
    const { equipment_ids } = Any.unpack(any, EquipmentRemovedPush);
    return { ids: equipment_ids.map(String), kind: "removed" };
  }
  if (Any.contains(any, PinPush)) {
    return {
      ids: Any.unpack(any, PinPush)
        .pinned_items.filter(
          (item) => item.type === PinnedItemType.PinnedItemType_EQUIPMENT
        )
        .map((item) => String(item.item_id)),
      kind: "locks",
    };
  }
  for (const type of [HeroUnlockedPush, HeroUpdatedPush]) {
    if (Any.contains(any, type)) {
      const { hero } = Any.unpack(any, type);
      return hero === undefined ? null : { hero, kind: "hero" };
    }
  }
  return null;
};

/** Whether a response reports an error instead of doing what was asked. */
export const isRefused = (wrapped: WrappedResponse): boolean =>
  wrapped.error_type !== 0 || wrapped.error_message !== "";

const toLockEvent = (request: TogglePinnedRequest): EquipmentEvent[] =>
  request.type === PinnedItemType.PinnedItemType_EQUIPMENT
    ? [
        {
          id: String(request.item_id),
          kind: "lock",
          locked: request.is_pinned,
        },
      ]
    : [];

const batchLocks = (
  request: Uint8Array,
  wrapped: WrappedResponse
): EquipmentEvent[] => {
  if (
    wrapped.response === undefined ||
    !Any.contains(wrapped.response, BatchResponse)
  ) {
    return [];
  }
  const answers = new Map(
    Any.unpack(wrapped.response, BatchResponse).responses.map((answer) => [
      String(answer.uuid?.bytes),
      answer,
    ])
  );
  return BatchRequest.fromBinary(request).requests.flatMap((entry) => {
    const answer = answers.get(String(entry.uuid?.bytes));
    const isDone =
      answer !== undefined &&
      answer.status_code === HTTP_OK &&
      (answer.response === undefined || !isRefused(answer.response));
    return isDone &&
      entry.url === TOGGLE_PIN_PATH &&
      entry.request !== undefined &&
      Any.contains(entry.request, TogglePinnedRequest)
      ? toLockEvent(Any.unpack(entry.request, TogglePinnedRequest))
      : [];
  });
};

/** Items locked or unlocked by a call, read from its request. */
const readToggles = (
  { pathname, request }: GameCall,
  wrapped: WrappedResponse
): EquipmentEvent[] => {
  if (request === undefined || isRefused(wrapped)) {
    return [];
  }
  try {
    if (pathname === TOGGLE_PIN_PATH) {
      return toLockEvent(TogglePinnedRequest.fromBinary(base64decode(request)));
    }
    return pathname === BATCH_PATH
      ? batchLocks(base64decode(request), wrapped)
      : [];
  } catch {
    // Not the request this path should carry: nothing is known to have changed.
    return [];
  }
};

/**
 * The equipment events of a captured response (base64). A response with the full hero list
 * (`HeroPush`, sent by startup) becomes one "full" event with every item it carries. Pass the
 * call it answers to read locks too.
 */
export const readEquipmentEvents = (
  base64: string,
  call?: GameCall
): EquipmentEvent[] => {
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return [];
  }
  const pushes = collectPushes(wrapped);
  const events: EquipmentEvent[] = [];
  const heroPushes = pushes.filter((any) => Any.contains(any, HeroPush));
  if (heroPushes.length > 0) {
    events.push({
      heroes: heroPushes.flatMap((any) => Any.unpack(any, HeroPush).unlocked),
      items: pushes
        .filter((any) => Any.contains(any, EquipmentPush))
        .flatMap((any) => Any.unpack(any, EquipmentPush).equipments),
      kind: "full",
    });
    const locks = pushes
      .filter((any) => Any.contains(any, PinPush))
      .flatMap((any) => toEvent(any) ?? []);
    // A player who locked nothing may get no list at startup.
    if (locks.length === 0 && call?.pathname === STARTUP_PATH) {
      locks.push({ ids: [], kind: "locks" });
    }
    events.push(...locks);
    return events;
  }
  for (const any of pushes) {
    const event = toEvent(any);
    if (event !== null) {
      events.push(event);
    }
  }
  if (call !== undefined) {
    events.push(...readToggles(call, wrapped));
  }
  return events;
};
