import { base64decode } from "@protobuf-ts/runtime";

import {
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

/**
 * Reads the equipment and hero pushes of any game response. Every equipment action (equip,
 * unequip, apply-loadout, level-up, sell) answers with the changed items' full state as pushes in
 * the root context; `/game/batch` nests one wrapped response per batched call.
 */

/** What a response changes, in the order the game sent it. */
export type EquipmentEvent =
  /** Startup (and resyncs): every unlocked hero and every item, replacing what was known. */
  | { heroes: HeroDTO[]; items: EquipmentDTO[]; kind: "full" }
  /** Items created or changed: their whole new state. */
  | { items: EquipmentDTO[]; kind: "items" }
  /** Items sold. */
  | { ids: string[]; kind: "removed" }
  /** A hero unlocked or changed. */
  | { hero: HeroDTO; kind: "hero" };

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
  for (const type of [HeroUnlockedPush, HeroUpdatedPush]) {
    if (Any.contains(any, type)) {
      const { hero } = Any.unpack(any, type);
      return hero === undefined ? null : { hero, kind: "hero" };
    }
  }
  return null;
};

/**
 * The equipment events of a captured response (base64). A response with the full hero list
 * (`HeroPush`, sent by startup) becomes one "full" event with every item it carries.
 */
export const readEquipmentEvents = (base64: string): EquipmentEvent[] => {
  const wrapped = readWrapped(base64);
  if (wrapped === null) {
    return [];
  }
  const pushes = collectPushes(wrapped);
  const heroPushes = pushes.filter((any) => Any.contains(any, HeroPush));
  if (heroPushes.length > 0) {
    return [
      {
        heroes: heroPushes.flatMap((any) => Any.unpack(any, HeroPush).unlocked),
        items: pushes
          .filter((any) => Any.contains(any, EquipmentPush))
          .flatMap((any) => Any.unpack(any, EquipmentPush).equipments),
        kind: "full",
      },
    ];
  }
  const events: EquipmentEvent[] = [];
  for (const any of pushes) {
    const event = toEvent(any);
    if (event !== null) {
      events.push(event);
    }
  }
  return events;
};
