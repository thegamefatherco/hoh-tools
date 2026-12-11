import { heroFromDto, itemFromDto } from "./model.ts";
import type {
  EquipmentDtoLike,
  HeroDtoLike,
  OwnedHero,
  OwnedItem,
} from "./model.ts";

/**
 * The player's equipment and heroes on one server, kept current from the game's pushes: every
 * equipment action answers with the changed items' whole state, so applying pushes in order is
 * enough (no need to interpret the requests).
 */
export interface EquipmentSnapshot {
  /** When the last full list (startup) was read. */
  capturedAt: number;
  heroes: Record<string, OwnedHero>;
  items: Record<string, OwnedItem>;
  /** When anything last changed. */
  updatedAt: number;
}

/** What a game response changes; `@hoh-tools/protobufs/equipment-events` produces these. */
export type EquipmentEventLike =
  | {
      heroes: readonly HeroDtoLike[];
      items: readonly EquipmentDtoLike[];
      kind: "full";
    }
  | { items: readonly EquipmentDtoLike[]; kind: "items" }
  | { ids: readonly string[]; kind: "removed" }
  | { hero: HeroDtoLike; kind: "hero" };

const byId = <T extends { id: string }>(
  values: readonly T[]
): Record<string, T> =>
  Object.fromEntries(values.map((value) => [value.id, value]));

const sameJson = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

const applyOne = (
  snapshot: EquipmentSnapshot,
  event: EquipmentEventLike,
  now: number
): EquipmentSnapshot => {
  switch (event.kind) {
    case "full": {
      return {
        capturedAt: now,
        heroes: byId(event.heroes.map(heroFromDto)),
        items: byId(event.items.map(itemFromDto)),
        updatedAt: now,
      };
    }
    case "items": {
      const changed = event.items
        .map(itemFromDto)
        .filter((item) => !sameJson(snapshot.items[item.id], item));
      if (changed.length === 0) {
        return snapshot;
      }
      return {
        ...snapshot,
        items: { ...snapshot.items, ...byId(changed) },
        updatedAt: now,
      };
    }
    case "removed": {
      const gone = event.ids.filter((id) => Object.hasOwn(snapshot.items, id));
      if (gone.length === 0) {
        return snapshot;
      }
      const removed = new Set(gone);
      const items = Object.fromEntries(
        Object.entries(snapshot.items).filter(([id]) => !removed.has(id))
      );
      return { ...snapshot, items, updatedAt: now };
    }
    case "hero": {
      const hero = heroFromDto(event.hero);
      if (sameJson(snapshot.heroes[hero.id], hero)) {
        return snapshot;
      }
      return {
        ...snapshot,
        heroes: { ...snapshot.heroes, [hero.id]: hero },
        updatedAt: now,
      };
    }
    default: {
      return snapshot;
    }
  }
};

/**
 * Applies a response's events in order. Returns the same object when nothing changed, so callers
 * can skip writing. Without a snapshot only a full list can start one: partial updates before the
 * first startup are dropped (they would describe a handful of items out of hundreds).
 */
export const applyEquipmentEvents = (
  snapshot: EquipmentSnapshot | undefined,
  events: readonly EquipmentEventLike[],
  now: number
): EquipmentSnapshot | undefined => {
  let current = snapshot;
  for (const event of events) {
    if (current === undefined) {
      if (event.kind === "full") {
        current = applyOne(
          { capturedAt: now, heroes: {}, items: {}, updatedAt: now },
          event,
          now
        );
      }
      continue;
    }
    current = applyOne(current, event, now);
  }
  return current;
};
